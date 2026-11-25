import type { SecretBox } from "~/features/databases/server/agent-commands";
import type {
  FixCard,
  FixRow,
  PatchEventView,
  PatchInventory,
} from "~/features/patching/patching";
import type { DbOrTx } from "~/platform/db";
import type { ReleaseLine as EndOfLifeLine } from "~/providers/endoflife/client";
import { and, desc, eq, gte, inArray, isNotNull, or } from "drizzle-orm";
import { listPostgresForPatching } from "~/features/app-databases/server/service";
import {
  deploymentStatuses,
  listAppServersForPatching,
  listAppsForPatching,
  queuePatchDeployment,
} from "~/features/apps/server/service";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import {
  cardFix,
  compareVersions,
  isTrackedTool,
  parseVersion,
  planRuntimePatch,
  POSTGRES_PATCH_TIMEOUT_MS,
  POSTGRES_PRODUCT,
  readyPatches,
  TRACKED_RUNTIMES,
} from "~/features/patching/patching";
import { PatchEvent, ReleaseLine } from "~/features/patching/server/schema";

type PatchEventRow = typeof PatchEvent.$inferSelect;

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
// Builds take CPU from the apps on the server. Each server gets a few patch builds per check.
export const MAX_PATCH_BUILDS_PER_SERVER = 2;

export interface PatchDeps {
  now: Date;
  box: SecretBox;
  releaseLines: (product: string) => Promise<EndOfLifeLine[]>;
}

const PRODUCTS = [
  ...new Set([
    ...Object.values(TRACKED_RUNTIMES).map((runtime) => runtime.product),
    POSTGRES_PRODUCT,
  ]),
];

// Keeps the last good lines when endoflife.date fails.
async function refreshReleaseLines(db: DbOrTx, deps: PatchDeps) {
  for (const product of PRODUCTS) {
    let lines: EndOfLifeLine[];
    try {
      lines = await deps.releaseLines(product);
    } catch (error) {
      console.error(`[patching] release lines for ${product} failed`, error);
      continue;
    }
    for (const line of lines) {
      const values = {
        product,
        name: line.name,
        latest: line.latest,
        latestDate: line.latestDate,
        eol: line.eol,
        checkedAt: deps.now,
      };
      await db
        .insert(ReleaseLine)
        .values(values)
        .onConflictDoUpdate({
          target: [ReleaseLine.product, ReleaseLine.name],
          set: values,
        });
    }
  }
}

export async function releaseLinesOf(db: DbOrTx, product: string) {
  return db
    .select({ name: ReleaseLine.name, latest: ReleaseLine.latest })
    .from(ReleaseLine)
    .where(eq(ReleaseLine.product, product));
}

function packagesLine(packages: { name: string; to: string }[]) {
  const names = packages.map((p) => p.name);
  return names.length > 4
    ? `${names.slice(0, 4).join(", ")} and ${names.length - 4} more`
    : names.join(", ");
}

// Each unattended-upgrades run an agent reported becomes one applied patch.
async function recordOsRuns(db: DbOrTx) {
  let recorded = 0;
  for (const server of await listAppServersForPatching(db, null)) {
    for (const run of server.host?.upgrades ?? []) {
      const [inserted] = await db
        .insert(PatchEvent)
        .values({
          workspaceId: server.workspaceId,
          key: `os:${server.id}:${run.at}`,
          kind: "os",
          mode: "automatic",
          status: "applied",
          appServerId: server.id,
          serverResourceId: server.serverResourceId,
          summary: `System updates: ${packagesLine(run.packages)}`,
          packages: run.packages,
          at: new Date(run.at),
        })
        .onConflictDoNothing({ target: PatchEvent.key })
        .returning();
      if (!inserted) continue;
      recorded++;
      await recordEvent(db, {
        workspaceId: server.workspaceId,
        actor: SYSTEM_AUDIT_ACTOR,
        type: "patch.applied",
        subject: {
          type: "server",
          id: server.serverResourceId,
          label: server.name,
        },
        details: {
          kind: "os",
          at: run.at,
          packages: run.packages.map((p) => `${p.name} ${p.to}`),
        },
      });
    }
  }
  return recorded;
}

async function finishEvent(
  db: DbOrTx,
  row: PatchEventRow,
  status: "applied" | "failed",
  at: Date,
  label: string,
) {
  await db
    .update(PatchEvent)
    .set({ status, at })
    .where(eq(PatchEvent.id, row.id));
  await recordEvent(db, {
    workspaceId: row.workspaceId,
    actor: SYSTEM_AUDIT_ACTOR,
    type: status === "applied" ? "patch.applied" : "patch.failed",
    subject: row.appId
      ? { type: "app", id: row.appId, label }
      : { type: "server", id: row.serverResourceId, label },
    details: { kind: row.kind, summary: row.summary },
  });
}

// Moves running patches on once their deploy or restart finished.
async function settleRunning(db: DbOrTx, now: Date) {
  const running = await db
    .select()
    .from(PatchEvent)
    .where(eq(PatchEvent.status, "running"));
  if (running.length === 0) return;
  const deployments = new Map(
    (
      await deploymentStatuses(
        db,
        running.flatMap((row) => (row.deploymentId ? [row.deploymentId] : [])),
      )
    ).map((row) => [row.id, row]),
  );
  const apps = new Map(
    (await listAppsForPatching(db, null)).map((app) => [app.id, app]),
  );
  const postgres = new Map(
    (await listPostgresForPatching(db, null)).map((pg) => [pg.appServerId, pg]),
  );
  for (const row of running) {
    if (row.kind === "runtime" && row.deploymentId) {
      const deployment = deployments.get(row.deploymentId);
      const label = apps.get(row.appId ?? "")?.name ?? "App";
      if (!deployment) {
        await finishEvent(db, row, "failed", now, label);
      } else if (
        deployment.status === "live" ||
        deployment.status === "superseded"
      ) {
        await finishEvent(
          db,
          row,
          "applied",
          deployment.finishedAt ?? now,
          label,
        );
      } else if (
        deployment.status === "failed" ||
        deployment.status === "cancelled"
      ) {
        await finishEvent(
          db,
          row,
          "failed",
          deployment.finishedAt ?? now,
          label,
        );
      }
    } else if (row.kind === "postgres") {
      const pg = postgres.get(row.appServerId ?? "");
      const version = parseVersion(pg?.serverVersion ?? "");
      const label = "Shared Postgres";
      if (version && row.target && compareVersions(version, row.target) >= 0) {
        await finishEvent(db, row, "applied", now, label);
      } else if (now.getTime() - row.at.getTime() > POSTGRES_PATCH_TIMEOUT_MS) {
        await finishEvent(db, row, "failed", now, label);
      }
    }
  }
}

// Builds Railpack apps again whose runtime is behind its newest patch and whose version Dokkr
// may move. One try per app and target version.
async function queueRuntimePatches(db: DbOrTx, deps: PatchDeps) {
  const linesByTool = new Map<
    string,
    { name: string; latest: string | null }[]
  >();
  for (const [tool, runtime] of Object.entries(TRACKED_RUNTIMES)) {
    linesByTool.set(tool, await releaseLinesOf(db, runtime.product));
  }
  const apps = (await listAppsForPatching(db, null)).filter(
    (app) =>
      app.status === "live" &&
      app.sourceKind === "git" &&
      app.commitSha !== null &&
      app.buildKind === "railpack",
  );
  if (apps.length === 0) return 0;
  const tried = new Set(
    (
      await db
        .select({ appId: PatchEvent.appId, target: PatchEvent.target })
        .from(PatchEvent)
        .where(
          and(
            eq(PatchEvent.kind, "runtime"),
            inArray(
              PatchEvent.appId,
              apps.map((app) => app.id),
            ),
          ),
        )
    ).map((row) => `${row.appId}|${row.target}`),
  );
  const perServer = new Map<string, number>();
  let queued = 0;
  for (const app of apps) {
    const targets = app.runtimes.flatMap((runtime) => {
      if (!isTrackedTool(runtime.tool)) return [];
      const plan = planRuntimePatch(
        runtime,
        app.buildKind,
        linesByTool.get(runtime.tool) ?? [],
      );
      if (plan.kind !== "automatic") return [];
      const target = `${runtime.tool}@${plan.target}`;
      if (tried.has(`${app.id}|${target}`)) return [];
      return [
        {
          target,
          summary: `${TRACKED_RUNTIMES[runtime.tool].label} ${runtime.version} → ${plan.target}`,
        },
      ];
    });
    if (targets.length === 0) continue;
    const server = app.appServerId ?? "";
    if ((perServer.get(server) ?? 0) >= MAX_PATCH_BUILDS_PER_SERVER) continue;
    // One app that cannot build again never stops the patches of the others.
    const deployment = await queuePatchDeployment(db, app.id, {
      box: deps.box,
      now: deps.now,
    }).catch((error: unknown) => {
      console.error(`[patching] patch build for app ${app.id} failed`, error);
      return null;
    });
    if (!deployment) continue;
    perServer.set(server, (perServer.get(server) ?? 0) + 1);
    queued++;
    // One build brings every runtime in the image up to date: one row per runtime.
    for (const item of targets) {
      await db
        .insert(PatchEvent)
        .values({
          workspaceId: app.workspaceId,
          key: `runtime:${deployment.id}:${item.target}`,
          kind: "runtime",
          mode: "automatic",
          status: "running",
          appServerId: app.appServerId,
          serverResourceId: app.serverResourceId,
          appId: app.id,
          deploymentId: deployment.id,
          target: item.target,
          summary: `${app.name}: ${item.summary}`,
          at: deps.now,
        })
        .onConflictDoNothing({ target: PatchEvent.key });
    }
  }
  return queued;
}

// The hourly patch check: newest releases, what the agents installed, finished patches, new rebuilds.
export async function runPatchCheck(db: DbOrTx, deps: PatchDeps) {
  await refreshReleaseLines(db, deps);
  const recorded = await recordOsRuns(db);
  await settleRunning(db, deps.now);
  const queued = await queueRuntimePatches(db, deps);
  return { recorded, queued };
}

function toView(row: PatchEventRow): PatchEventView {
  return {
    id: row.id,
    kind: row.kind,
    mode: row.mode,
    status: row.status,
    appId: row.appId,
    appServerId: row.appServerId,
    target: row.target,
    summary: row.summary,
    at: row.at.toISOString(),
    packages: row.packages,
  };
}

// Everything the fix decisions need about one workspace.
export async function loadInventory(
  db: DbOrTx,
  workspaceId: string,
  now: Date,
): Promise<PatchInventory> {
  const servers = await listAppServersForPatching(db, workspaceId);
  const apps = await listAppsForPatching(db, workspaceId);
  const postgres = await listPostgresForPatching(db, workspaceId);
  const serverName = new Map(servers.map((s) => [s.id, s.name]));
  const events = await db
    .select()
    .from(PatchEvent)
    .where(
      and(
        eq(PatchEvent.workspaceId, workspaceId),
        or(
          gte(PatchEvent.at, new Date(now.getTime() - 5 * WEEK_MS)),
          eq(PatchEvent.status, "running"),
          isNotNull(PatchEvent.target),
        ),
      ),
    )
    .orderBy(desc(PatchEvent.at))
    .limit(500);
  return {
    servers: servers.map((server) => ({
      id: server.serverResourceId,
      appServerId: server.id,
      name: server.name,
      host: server.host,
      appNames: apps
        .filter((app) => app.appServerId === server.id)
        .map((app) => app.name),
    })),
    postgres: postgres.map((pg) => ({
      instanceId: pg.id,
      appServerId: pg.appServerId,
      serverId: pg.serverResourceId,
      serverName: serverName.get(pg.appServerId) ?? "App server",
      version: parseVersion(pg.serverVersion ?? ""),
      appCount: pg.appCount,
    })),
    apps: apps.map((app) => ({
      id: app.id,
      name: app.name,
      serverName: serverName.get(app.appServerId ?? "") ?? "its server",
      buildKind: app.buildKind,
      runtimes: app.runtimes,
    })),
    events: events.map(toView),
  };
}

export interface PatchOverview {
  appliedThisWeek: number;
  recent: PatchEventView[];
  ready: FixRow[];
}

export async function getPatchOverview(
  db: DbOrTx,
  workspaceId: string,
  now: Date,
): Promise<PatchOverview> {
  const inventory = await loadInventory(db, workspaceId, now);
  const weekAgo = now.getTime() - WEEK_MS;
  const applied = inventory.events.filter(
    (event) =>
      event.mode === "automatic" &&
      event.status === "applied" &&
      Date.parse(event.at) >= weekAgo,
  );
  return {
    appliedThisWeek: applied.length,
    recent: applied.slice(0, 5),
    ready: readyPatches(inventory, await releaseLinesOf(db, POSTGRES_PRODUCT)),
  };
}

// The fix status of each vulnerability card for this workspace, by card ID.
export async function getCardFixes(
  db: DbOrTx,
  workspaceId: string,
  cards: (FixCard & { id: string })[],
  now: Date,
) {
  const inventory = await loadInventory(db, workspaceId, now);
  return Object.fromEntries(
    cards.map((card) => [card.id, cardFix(card, inventory)]),
  );
}
