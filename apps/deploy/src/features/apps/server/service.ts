import type { HostMetrics } from "~/features/apps/host-protocol";
import type { AppDeps } from "~/features/apps/server/app-deps";
import type { QueuedHostCommand } from "~/features/apps/server/host-commands";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type {
  DiskReading,
  HostHistory,
  MemoryReading,
} from "~/features/servers/host-history";
import type { DbOrTx } from "~/platform/db";
import type { Clock } from "~/providers/hetzner/clock";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod/v4";
import {
  formatMb,
  postgresHeadroom,
} from "~/features/app-databases/app-databases";
import { ciSnippets } from "~/features/apps/ci-snippets";
import {
  adviseAppLimits,
  adviseServerLimits,
  LIMIT_WINDOW_MS,
} from "~/features/apps/limit-advice";
import { adviseServer } from "~/features/apps/server-advice";
import { appServersByResource } from "~/features/apps/server/app-servers";
import { listAppDomains } from "~/features/apps/server/domains";
import { listEnvKeys } from "~/features/apps/server/env-vars";
import { listConnections } from "~/features/apps/server/git-access";
import { sealHostCommand } from "~/features/apps/server/host-commands";
import {
  App,
  AppMove,
  AppServer,
  AppServerMetricSample,
  Deployment,
  DeploymentLog,
} from "~/features/apps/server/schema";
import {
  defaultCloudDeps,
  getResource,
  goneTimes,
  listResources,
} from "~/features/cloud-resources/server/service";
import { enqueueSealedCommand } from "~/features/databases/server/agent-commands";
import { diskUsage } from "~/features/servers/disk-usage";
import { getCreateOptions } from "~/features/servers/server/service";
import { systemClock } from "~/providers/hetzner/clock";

export {
  appServerDiskByResource,
  prepareAppServer,
  registerAppServer,
  findAppServer,
  requireAppServer,
} from "~/features/apps/server/app-servers";
export {
  appOperations,
  createAppOperations,
} from "~/features/apps/server/operations";
export type { AppDeps, LoadedAppDeps } from "~/features/apps/server/app-deps";
export { loadAppDeps } from "~/features/apps/server/app-deps";
export {
  failedDeployments,
  silentAppServers,
} from "~/features/apps/server/operator-health";
export {
  listEnvKeys,
  setEnvValues,
  unsetEnvKeys,
} from "~/features/apps/server/env-vars";
export { queueEnvRestart } from "~/features/apps/server/deployments";
export { assertAppNotMoving } from "~/features/apps/server/move-gate";
export {
  deploymentStatuses,
  listAppServersForPatching,
  listAppsForPatching,
  queuePatchDeployment,
} from "~/features/apps/server/patch-deploys";
export type { QueuedHostCommand } from "~/features/apps/server/host-commands";
export { requireConnection as requireGitConnection } from "~/features/apps/server/git-access";

export type AppRow = typeof App.$inferSelect;

// Seals the command's secret paths and queues it for the server's agent.
export async function queueHostCommand(
  db: DbOrTx,
  input: { appServerId: string; command: QueuedHostCommand; planId?: string },
  box: SecretBox,
) {
  return enqueueSealedCommand(db, {
    target: { appServerId: input.appServerId },
    type: input.command.type,
    payload: sealHostCommand(input.command, box),
    planId: input.planId,
  });
}

// Apps whose persistent folder gets a locked copy tonight: a dataPath, deployed once, on a ready
// server, and not in the middle of a move (the move stops the app and copies the folder itself).
export async function listDataCopyTargets(db: DbOrTx) {
  return db
    .select({
      appId: App.id,
      workspaceId: App.workspaceId,
      appServerId: AppServer.id,
      appSlug: App.slug,
      hostProtocol: AppServer.hostProtocol,
    })
    .from(App)
    .innerJoin(AppServer, eq(AppServer.id, App.appServerId))
    .where(
      and(
        isNull(App.deletedAt),
        isNotNull(App.dataPath),
        isNotNull(App.currentDeploymentId),
        eq(AppServer.status, "ready"),
        notExists(
          db
            .select({ id: AppMove.id })
            .from(AppMove)
            .where(
              and(
                eq(AppMove.appId, App.id),
                inArray(AppMove.status, ["running", "rolling_back"]),
              ),
            ),
        ),
      ),
    )
    .orderBy(asc(App.slug));
}

// An app server of the workspace by its profile ID.
// App servers whose server Hetzner deleted, with the time it went. A missing row counts as gone at `now`.
export async function goneAppServers(
  db: DbOrTx,
  appServerIds: string[],
  now: Date,
) {
  const gone = new Map<string, Date>();
  if (appServerIds.length === 0) return gone;
  const rows = await db
    .select({ id: AppServer.id, serverResourceId: AppServer.serverResourceId })
    .from(AppServer)
    .where(inArray(AppServer.id, appServerIds));
  const times = await goneTimes(
    db,
    rows.map((row) => row.serverResourceId),
  );
  const found = new Set(rows.map((row) => row.id));
  for (const id of appServerIds) if (!found.has(id)) gone.set(id, now);
  for (const row of rows) {
    const at = times.get(row.serverResourceId);
    if (at) gone.set(row.id, at);
  }
  return gone;
}

export async function getAppServerProfile(
  db: DbOrTx,
  workspaceId: string,
  appServerId: string,
) {
  const [row] = await db
    .select({
      id: AppServer.id,
      serverResourceId: AppServer.serverResourceId,
      status: AppServer.status,
      lastHeartbeatAt: AppServer.lastHeartbeatAt,
      latestMetrics: AppServer.latestMetrics,
    })
    .from(AppServer)
    .where(
      and(
        eq(AppServer.id, appServerId),
        eq(AppServer.workspaceId, workspaceId),
      ),
    );
  return row ?? null;
}

// The apps on an app server with their memory limit and, when the agent reported it, their use.
export async function appServerMemory(db: DbOrTx, appServerId: string) {
  const [server] = await db
    .select({ latestMetrics: AppServer.latestMetrics })
    .from(AppServer)
    .where(eq(AppServer.id, appServerId));
  const apps = await db
    .select({
      id: App.id,
      slug: App.slug,
      name: App.name,
      memoryMb: App.memoryMb,
    })
    .from(App)
    .where(and(eq(App.appServerId, appServerId), isNull(App.deletedAt)));
  return apps.map((app) => {
    const live = server?.latestMetrics?.apps.find(
      (entry) => entry.appSlug === app.slug,
    );
    return {
      ...app,
      memoryLimitMb: app.memoryMb,
      usedMb:
        live && live.state !== "missing" && live.state !== "exited"
          ? Math.round(live.memoryBytes / 2 ** 20)
          : null,
    };
  });
}

export function appNotFound() {
  return new TRPCError({ code: "NOT_FOUND", message: "App not found." });
}

// An app of the workspace that is not deleted. Another workspace's app is NOT_FOUND.
export async function getOwnedApp(db: DbOrTx, workspaceId: string, id: string) {
  if (!z.uuid().safeParse(id).success) throw appNotFound();
  const [app] = await db
    .select()
    .from(App)
    .where(
      and(
        eq(App.id, id),
        eq(App.workspaceId, workspaceId),
        isNull(App.deletedAt),
      ),
    );
  if (!app) throw appNotFound();
  return app;
}

// Live apps on one app server by slug, for lines an agent sends.
export async function liveAppsOnServer(
  db: DbOrTx,
  appServerId: string,
  slugs: string[],
) {
  if (slugs.length === 0) return [];
  return db
    .select({ id: App.id, slug: App.slug })
    .from(App)
    .where(
      and(
        eq(App.appServerId, appServerId),
        isNull(App.deletedAt),
        inArray(App.slug, slugs),
      ),
    );
}

// The app and commit of each deployment, for log lines that name one.
export async function deploymentsByIds(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      id: Deployment.id,
      appId: Deployment.appId,
      commitSha: Deployment.commitSha,
      createdAt: Deployment.createdAt,
    })
    .from(Deployment)
    .where(inArray(Deployment.id, ids));
}

type LiveApp = HostMetrics["apps"][number];

function liveOf(metrics: HostMetrics | null | undefined, slug: string) {
  const found = metrics?.apps.find((entry: LiveApp) => entry.appSlug === slug);
  return found
    ? {
        state: found.state,
        cpuPercent: found.cpuPercent,
        memoryBytes: found.memoryBytes,
        memoryLimitBytes: found.memoryLimitBytes,
        restarts: found.restarts,
        imageBytes: found.imageBytes ?? null,
        dataBytes: found.dataBytes ?? null,
      }
    : null;
}

// The number of the deploy that a rollback runs again, so lists can show "Rollback to #12".
// Qualified by hand: Drizzle leaves columns unqualified in single-table selects.
export const rollbackOfNumber = sql<
  number | null
>`(select rollback_target.number from ${Deployment} rollback_target where rollback_target.id = "deployment"."rollback_of_id")`;

const deploymentSummary = {
  id: Deployment.id,
  appId: Deployment.appId,
  number: Deployment.number,
  trigger: Deployment.trigger,
  status: Deployment.status,
  branch: Deployment.branch,
  commitSha: Deployment.commitSha,
  commitMessage: Deployment.commitMessage,
  commitAuthor: Deployment.commitAuthor,
  image: Deployment.image,
  sourceImage: Deployment.sourceImage,
  rollbackOfId: Deployment.rollbackOfId,
  rollbackOfNumber,
  error: Deployment.error,
  logTruncated: Deployment.logTruncated,
  createdAt: Deployment.createdAt,
  startedAt: Deployment.startedAt,
  finishedAt: Deployment.finishedAt,
};

type DeploymentSummaryRow = {
  [
    K in Exclude<keyof typeof deploymentSummary, "rollbackOfNumber">
  ]: (typeof Deployment.$inferSelect)[K];
} & { rollbackOfNumber: number | null };

function withDuration(row: DeploymentSummaryRow) {
  return {
    ...row,
    durationMs:
      row.startedAt && row.finishedAt
        ? row.finishedAt.getTime() - row.startedAt.getTime()
        : null,
  };
}

async function lastDeployments(db: DbOrTx, appIds: string[]) {
  if (appIds.length === 0) return new Map<string, DeploymentSummaryRow>();
  const rows = await db
    .selectDistinctOn([Deployment.appId], deploymentSummary)
    .from(Deployment)
    .where(inArray(Deployment.appId, appIds))
    .orderBy(Deployment.appId, desc(Deployment.number));
  return new Map(rows.map((row) => [row.appId, row]));
}

// Every app with its server, last deployment, domains and live CPU and memory.
export async function listApps(
  db: DbOrTx,
  workspaceId: string,
  filter: { serverId?: string } = {},
) {
  const apps = await db
    .select()
    .from(App)
    .where(
      and(
        eq(App.workspaceId, workspaceId),
        isNull(App.deletedAt),
        filter.serverId ? eq(App.serverResourceId, filter.serverId) : undefined,
      ),
    )
    .orderBy(asc(App.name));
  const ids = apps.map((app) => app.id);
  const serverIds = [
    ...new Set(
      apps.flatMap((app) =>
        app.serverResourceId ? [app.serverResourceId] : [],
      ),
    ),
  ];
  const [servers, profiles, last, domains] = await Promise.all([
    listResources(db, workspaceId, "server"),
    appServersByResource(db, workspaceId, serverIds),
    lastDeployments(db, ids),
    listAppDomains(db, ids),
  ]);
  const serverById = new Map(servers.map((server) => [server.id, server]));
  return apps.map((app) => {
    const server = app.serverResourceId
      ? serverById.get(app.serverResourceId)
      : undefined;
    const profile = app.serverResourceId
      ? profiles.get(app.serverResourceId)
      : undefined;
    const deployment = last.get(app.id);
    return {
      id: app.id,
      name: app.name,
      slug: app.slug,
      status: app.status,
      sourceMode: app.sourceMode,
      gitProvider: app.gitProvider,
      repo: app.repoFullName,
      branch: app.branch,
      deployOnPush: app.deployOnPush,
      server: server
        ? {
            id: server.id,
            name: server.name,
            ipv4: server.data.ipv4,
            agentStatus: profile?.status ?? null,
          }
        : null,
      lastDeployment: deployment ? withDuration(deployment) : null,
      domains: domains
        .filter((domain) => domain.appId === app.id)
        .map((domain) => ({
          domain: domain.domain,
          status: domain.status,
          statusMessage: domain.statusMessage,
        })),
      live: liveOf(profile?.latestMetrics, app.slug),
      createdAt: app.createdAt,
    };
  });
}

export type AppSummary = Awaited<ReturnType<typeof listApps>>[number];

// Names only, for features that point at apps (buckets).
export function listAppNames(db: DbOrTx, workspaceId: string) {
  return db
    .select({ id: App.id, name: App.name, slug: App.slug })
    .from(App)
    .where(and(eq(App.workspaceId, workspaceId), isNull(App.deletedAt)))
    .orderBy(asc(App.name));
}

// One app with its settings, env keys (never values), domains and current deployment.
export async function getAppDetail(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const app = await getOwnedApp(db, workspaceId, id);
  const summary = (await listApps(db, workspaceId)).find(
    (row) => row.id === app.id,
  );
  if (!summary) throw appNotFound();
  const [env, domains, current] = await Promise.all([
    listEnvKeys(db, app.id),
    listAppDomains(db, [app.id]),
    app.currentDeploymentId
      ? db
          .select({ ...deploymentSummary, buildKind: Deployment.buildKind })
          .from(Deployment)
          .where(eq(Deployment.id, app.currentDeploymentId))
      : Promise.resolve([]),
  ]);
  const live = current[0];
  const { moveViewOf } = await import("~/features/apps/server/app-move");
  return {
    ...summary,
    move: await moveViewOf(db, workspaceId, app.id),
    id: app.id,
    name: app.name,
    slug: app.slug,
    status: app.status,
    settings: {
      port: app.port,
      healthCheckPath: app.healthCheckPath,
      resourceMode: app.resourceMode,
      memoryMb: app.memoryMb,
      cpus: app.cpus,
      releaseCommand: app.releaseCommand,
      dataPath: app.dataPath,
      publicPorts: app.publicPorts,
      build: app.build,
    },
    git:
      app.sourceMode === "git" && app.gitConnectionId
        ? {
            connectionId: app.gitConnectionId,
            provider: app.gitProvider,
            repo: app.repoFullName,
            branch: app.branch,
            webhook:
              app.gitProvider === "gitlab"
                ? app.gitlabHookId
                  ? ("installed" as const)
                  : ("missing" as const)
                : ("app" as const),
          }
        : null,
    // The repository an image app keeps, so switching back to git is one step.
    linkedRepo: app.repoFullName
      ? {
          connectionId: app.gitConnectionId,
          provider: app.gitProvider,
          repo: app.repoFullName,
          branch: app.branch,
        }
      : null,
    pendingImage: app.sourceMode === "image" ? app.pendingImage : null,
    env,
    domains: domains.map((domain) => ({
      id: domain.id,
      domain: domain.domain,
      dnsMode: domain.dnsMode,
      status: domain.status,
      statusMessage: domain.statusMessage,
      checkedAt: domain.checkedAt,
      dokkrRecords: domain.managedRecords.map((record) => record.type),
    })),
    deployTokenSet: app.deployTokenHash !== null,
    registry: {
      host: app.registryHost,
      user: app.registryUser,
      passwordSet: app.encryptedRegistryPassword !== null,
    },
    currentDeployment: live ? withDuration(live) : null,
    // How the live version was built. A Railpack start command does not fit CI images.
    liveBuildKind: live?.buildKind ?? null,
  };
}

export async function listDeployments(
  db: DbOrTx,
  workspaceId: string,
  input: { appId: string; cursor?: string | null; limit: number },
) {
  const app = await getOwnedApp(db, workspaceId, input.appId);
  let before: number | null = null;
  if (input.cursor) {
    const [cursor] = await db
      .select({ number: Deployment.number })
      .from(Deployment)
      .where(
        and(eq(Deployment.id, input.cursor), eq(Deployment.appId, app.id)),
      );
    before = cursor?.number ?? null;
  }
  const rows = await db
    .select(deploymentSummary)
    .from(Deployment)
    .where(
      and(
        eq(Deployment.appId, app.id),
        before === null ? undefined : lt(Deployment.number, before),
      ),
    )
    .orderBy(desc(Deployment.number))
    .limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  return {
    items: page.map(withDuration),
    nextCursor: rows.length > input.limit ? (page.at(-1)?.id ?? null) : null,
  };
}

export async function getDeployment(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select(deploymentSummary)
    .from(Deployment)
    .innerJoin(App, eq(App.id, Deployment.appId))
    .where(and(eq(Deployment.id, id), eq(App.workspaceId, workspaceId)));
  return row ? withDuration(row) : null;
}

export async function requireDeployment(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const found = await getDeployment(db, workspaceId, id);
  if (!found) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Deployment not found.",
    });
  }
  return found;
}

export interface LogChunk {
  position: number;
  stream: (typeof DeploymentLog.$inferSelect)["stream"];
  lines: string[];
  createdAt: Date;
}

// Log chunks after a position, oldest first.
export async function readDeploymentLogs(
  db: DbOrTx,
  deploymentId: string,
  input: { after?: number; limit?: number } = {},
): Promise<LogChunk[]> {
  return db
    .select({
      position: DeploymentLog.position,
      stream: DeploymentLog.stream,
      lines: DeploymentLog.lines,
      createdAt: DeploymentLog.createdAt,
    })
    .from(DeploymentLog)
    .where(
      and(
        eq(DeploymentLog.deploymentId, deploymentId),
        input.after === undefined
          ? undefined
          : gt(DeploymentLog.position, input.after),
      ),
    )
    .orderBy(asc(DeploymentLog.position))
    .limit(input.limit ?? 200);
}

// The last lines of a deployment's log, for agents. Logs never hold Dokkr secrets:
// the agent scrubs env values and tokens before it sends them.
export async function tailDeploymentLogs(
  db: DbOrTx,
  workspaceId: string,
  deploymentId: string,
  lines: number,
) {
  const deployment = await requireDeployment(db, workspaceId, deploymentId);
  const chunks = await db
    .select({ stream: DeploymentLog.stream, lines: DeploymentLog.lines })
    .from(DeploymentLog)
    .where(eq(DeploymentLog.deploymentId, deployment.id))
    .orderBy(desc(DeploymentLog.position))
    .limit(Math.max(1, Math.ceil(lines / 10)) + 20);
  const all = chunks
    .reverse()
    .flatMap((chunk) => chunk.lines.map((line) => `[${chunk.stream}] ${line}`));
  return { deployment, lines: all.slice(-lines) };
}

const FINAL = new Set(["live", "failed", "cancelled", "superseded"]);

// Existing log chunks, then new ones as the agent posts them, until the deployment finishes.
export async function* watchDeploymentLogs(
  db: DbOrTx,
  args: {
    workspaceId: string;
    deploymentId: string;
    after?: number;
    signal?: AbortSignal;
    clock?: Clock;
    pollMs?: number;
    maxWatchMs?: number;
  },
): AsyncGenerator<{ chunk: LogChunk | null; status: string }> {
  const clock = args.clock ?? systemClock;
  const deadline = clock.now() + (args.maxWatchMs ?? 60 * 60 * 1000);
  let after = args.after;
  let lastStatus: string | null = null;
  while (!args.signal?.aborted) {
    const deployment = await requireDeployment(
      db,
      args.workspaceId,
      args.deploymentId,
    );
    const chunks = await readDeploymentLogs(db, deployment.id, {
      after,
      limit: 500,
    });
    for (const chunk of chunks) {
      after = chunk.position;
      yield { chunk, status: deployment.status };
    }
    if (deployment.status !== lastStatus) {
      lastStatus = deployment.status;
      yield { chunk: null, status: deployment.status };
    }
    if (chunks.length === 500) continue;
    if (FINAL.has(deployment.status) || clock.now() >= deadline) return;
    try {
      await clock.sleep(args.pollMs ?? 1000, args.signal);
    } catch {
      return;
    }
  }
}

export async function listGitConnections(db: DbOrTx, workspaceId: string) {
  return listConnections(db, workspaceId);
}

export async function getCiSnippets(
  db: DbOrTx,
  workspaceId: string,
  appId: string,
  baseUrl: string,
) {
  const app = await getOwnedApp(db, workspaceId, appId);
  const source = {
    name: app.name,
    slug: app.slug,
    branch: app.branch,
    gitProvider: app.gitProvider,
    sourceMode: app.sourceMode,
    build: app.build,
  };
  const tokens = ["app", "workspace"] as const;
  const registries = ["own", "dockerhub"] as const;
  return {
    deployTokenSet: app.deployTokenHash !== null,
    snippets: tokens.flatMap((token) =>
      registries.flatMap((registry) =>
        ciSnippets(source, baseUrl, token, registry),
      ),
    ),
  };
}

async function appServerOf(db: DbOrTx, workspaceId: string, serverId: string) {
  const [profile] = await db
    .select({
      id: AppServer.id,
      lastHeartbeatAt: AppServer.lastHeartbeatAt,
      latestMetrics: AppServer.latestMetrics,
    })
    .from(AppServer)
    .where(
      and(
        eq(AppServer.workspaceId, workspaceId),
        eq(AppServer.serverResourceId, serverId),
      ),
    );
  return profile ?? null;
}

function lastHostReadings(
  profile: NonNullable<Awaited<ReturnType<typeof appServerOf>>>,
): { disk: DiskReading | null; memory: MemoryReading | null } {
  const metrics = profile.latestMetrics;
  if (!metrics || !profile.lastHeartbeatAt) return { disk: null, memory: null };
  const t = profile.lastHeartbeatAt.getTime();
  return {
    disk: {
      t,
      usedBytes: metrics.diskUsedBytes,
      totalBytes: metrics.diskTotalBytes,
      freeBytes: metrics.diskFreeBytes ?? null,
    },
    memory: {
      t,
      usedBytes: metrics.memoryUsedBytes,
      totalBytes: metrics.memoryTotalBytes,
    },
  };
}

// Nulls when the server runs no agent or the agent has not reported yet.
export async function getLatestHostReadings(
  db: DbOrTx,
  workspaceId: string,
  serverId: string,
) {
  const profile = await appServerOf(db, workspaceId, serverId);
  return profile ? lastHostReadings(profile) : { disk: null, memory: null };
}

// One reading per metrics sample, then the agent's last report, which is newer.
// Null when the server runs no agent, so the page shows no disk or memory chart.
export async function getServerHostHistory(
  db: DbOrTx,
  workspaceId: string,
  serverId: string,
  since: Date,
): Promise<HostHistory | null> {
  const profile = await appServerOf(db, workspaceId, serverId);
  if (!profile) return null;
  const rows = await db
    .select({
      at: AppServerMetricSample.at,
      memoryUsedBytes: AppServerMetricSample.memoryUsedBytes,
      memoryTotalBytes: AppServerMetricSample.memoryTotalBytes,
      diskUsedBytes: AppServerMetricSample.diskUsedBytes,
      diskTotalBytes: AppServerMetricSample.diskTotalBytes,
      diskFreeBytes: AppServerMetricSample.diskFreeBytes,
    })
    .from(AppServerMetricSample)
    .where(
      and(
        eq(AppServerMetricSample.appServerId, profile.id),
        gte(AppServerMetricSample.at, since),
      ),
    )
    .orderBy(asc(AppServerMetricSample.at));
  const disk = rows.flatMap((row) =>
    row.diskUsedBytes === null || row.diskTotalBytes === null
      ? []
      : [
          {
            t: row.at.getTime(),
            usedBytes: row.diskUsedBytes,
            totalBytes: row.diskTotalBytes,
            freeBytes: row.diskFreeBytes,
          },
        ],
  );
  const memory = rows.map((row) => ({
    t: row.at.getTime(),
    usedBytes: row.memoryUsedBytes,
    totalBytes: row.memoryTotalBytes,
  }));
  const last = lastHostReadings(profile);
  const isNewer = (reading: { t: number }, after: { t: number }[]) =>
    reading.t >= since.getTime() && reading.t > (after.at(-1)?.t ?? 0);
  if (last.disk && isNewer(last.disk, disk)) disk.push(last.disk);
  if (last.memory && isNewer(last.memory, memory)) memory.push(last.memory);
  return { disk, memory };
}

// The apps on one server with their CPU and memory, and advice from 24 h of samples.
export async function getServerAppsSummary(
  db: DbOrTx,
  workspace: WorkspaceRow,
  serverId: string,
  deps: AppDeps = defaultCloudDeps,
  now = new Date(),
) {
  const server = await getResource(db, workspace.id, "server", serverId);
  if (!server) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Server not found." });
  }
  const [profile] = await db
    .select({
      id: AppServer.id,
      status: AppServer.status,
      lastHeartbeatAt: AppServer.lastHeartbeatAt,
      latestMetrics: AppServer.latestMetrics,
    })
    .from(AppServer)
    .where(
      and(
        eq(AppServer.workspaceId, workspace.id),
        eq(AppServer.serverResourceId, server.id),
      ),
    );
  const apps = await listApps(db, workspace.id, { serverId: server.id });
  if (!profile) {
    return { appServer: false as const, apps, totals: null, advice: [] };
  }
  const samples = await db
    .select({
      at: AppServerMetricSample.at,
      cpuPercent: AppServerMetricSample.cpuPercent,
      memoryUsedBytes: AppServerMetricSample.memoryUsedBytes,
      memoryTotalBytes: AppServerMetricSample.memoryTotalBytes,
      apps: AppServerMetricSample.apps,
    })
    .from(AppServerMetricSample)
    .where(
      and(
        eq(AppServerMetricSample.appServerId, profile.id),
        gte(
          AppServerMetricSample.at,
          new Date(now.getTime() - 24 * 60 * 60 * 1000),
        ),
      ),
    )
    .orderBy(asc(AppServerMetricSample.at));
  const options = await getCreateOptions(db, workspace, deps);
  const location = server.data.location;
  const current = server.data.serverType;
  const priced = options.serverTypes.map((type) => ({
    name: type.name,
    cores: type.cores,
    memoryGb: type.memoryGb,
    group: type.group,
    architecture: type.architecture,
    locked: type.locked,
    availableIn: type.availableIn,
    monthlyCents:
      type.prices.find((price) => price.location === location)?.monthlyCents ??
      null,
  }));
  const currentPriced = priced.find((type) => type.name === current.name);
  const candidates = priced.filter(
    (type) =>
      type.name !== current.name &&
      type.group === currentPriced?.group &&
      type.architecture === current.architecture &&
      type.locked === null &&
      type.availableIn.includes(location),
  );
  const result = adviseServer({
    samples,
    now,
    current: {
      name: current.name,
      cores: current.cores,
      memoryGb: current.memoryGb,
      monthlyCents: currentPriced?.monthlyCents ?? null,
    },
    candidates,
    apps: apps.map((app) => ({ slug: app.slug, name: app.name })),
    diskPercent: diskUsage(profile.latestMetrics)?.percent ?? null,
  });
  const { postgresMemoryOf, findSharedPostgresId } =
    await import("~/features/app-databases/server/service");
  const postgresMb = await postgresMemoryOf(db, profile.id);
  const headroom = postgresHeadroom({
    serverMemoryMb: Math.round(current.memoryGb * 1024),
    apps: await appServerMemory(db, profile.id),
    postgresMb: postgresMb ?? 0,
  });
  const advice = [...result.advice];
  if (
    postgresMb !== null &&
    !headroom.fits &&
    !advice.some((entry) => entry.kind === "memory")
  ) {
    advice.push({
      kind: "memory",
      message: `Apps (${formatMb(headroom.appsMb)}), the shared Postgres (${formatMb(postgresMb)}) and the system (${formatMb(headroom.systemMb)}) need more than the server's ${formatMb(headroom.totalMb)}: resize the server or move an app to a new server.`,
      upgrade: null,
      moveApp: null,
    });
  }
  return {
    appServer: true as const,
    postgres:
      postgresMb === null
        ? null
        : {
            id: await findSharedPostgresId(db, profile.id),
            memoryMb: postgresMb,
          },
    headroom,
    agent: {
      status: profile.status,
      lastHeartbeatAt: profile.lastHeartbeatAt,
    },
    live: profile.latestMetrics
      ? {
          cpuPercent: profile.latestMetrics.cpuPercent,
          memoryUsedBytes: profile.latestMetrics.memoryUsedBytes,
          memoryTotalBytes: profile.latestMetrics.memoryTotalBytes,
          diskUsedBytes: profile.latestMetrics.diskUsedBytes,
          diskTotalBytes: profile.latestMetrics.diskTotalBytes,
          diskFreeBytes: profile.latestMetrics.diskFreeBytes ?? null,
        }
      : null,
    apps: apps.map((app) => ({
      ...app,
      average: result.apps.find((entry) => entry.slug === app.slug) ?? null,
    })),
    totals: {
      samples: result.samples,
      cpuAvgPercent: result.cpuAvgPercent,
      memoryAvgPercent: result.memoryAvgPercent,
    },
    advice,
  };
}

// Apps that use far more or far less than their limits over 7 days, and app servers near their limits.
export async function getLimitSuggestions(
  db: DbOrTx,
  workspaceId: string,
  now = new Date(),
) {
  const [apps, profiles, servers] = await Promise.all([
    db
      .select({
        id: App.id,
        slug: App.slug,
        name: App.name,
        resourceMode: App.resourceMode,
        memoryMb: App.memoryMb,
        cpus: App.cpus,
        appServerId: App.appServerId,
      })
      .from(App)
      .where(and(eq(App.workspaceId, workspaceId), isNull(App.deletedAt))),
    db
      .select({
        id: AppServer.id,
        serverResourceId: AppServer.serverResourceId,
      })
      .from(AppServer)
      .where(eq(AppServer.workspaceId, workspaceId)),
    listResources(db, workspaceId, "server"),
  ]);
  if (profiles.length === 0) return { apps: [], servers: [] };
  const rows = await db
    .select({
      appServerId: AppServerMetricSample.appServerId,
      at: AppServerMetricSample.at,
      cpuPercent: AppServerMetricSample.cpuPercent,
      memoryUsedBytes: AppServerMetricSample.memoryUsedBytes,
      memoryTotalBytes: AppServerMetricSample.memoryTotalBytes,
      apps: AppServerMetricSample.apps,
    })
    .from(AppServerMetricSample)
    .where(
      and(
        inArray(
          AppServerMetricSample.appServerId,
          profiles.map((profile) => profile.id),
        ),
        gte(
          AppServerMetricSample.at,
          new Date(now.getTime() - LIMIT_WINDOW_MS),
        ),
      ),
    );
  const nameOf = new Map(servers.map((server) => [server.id, server.name]));
  return {
    apps: profiles.flatMap((profile) =>
      adviseAppLimits({
        samples: rows.filter((row) => row.appServerId === profile.id),
        now,
        // Auto apps have no limit to tune.
        apps: apps.filter(
          (app) =>
            app.appServerId === profile.id && app.resourceMode === "reserved",
        ),
      }),
    ),
    servers: profiles.flatMap((profile) => {
      const name = nameOf.get(profile.serverResourceId);
      if (name === undefined) return [];
      return adviseServerLimits({
        serverId: profile.serverResourceId,
        serverName: name,
        samples: rows.filter((row) => row.appServerId === profile.id),
        now,
      });
    }),
  };
}

// Deploys of the apps on one server that started or ended after `since`, for chart markers.
export async function listServerDeployments(
  db: DbOrTx,
  workspaceId: string,
  serverId: string,
  since: Date,
) {
  return db
    .select({
      id: Deployment.id,
      appId: Deployment.appId,
      appName: App.name,
      number: Deployment.number,
      status: Deployment.status,
      startedAt: Deployment.startedAt,
      finishedAt: Deployment.finishedAt,
    })
    .from(Deployment)
    .innerJoin(App, eq(App.id, Deployment.appId))
    .where(
      and(
        eq(Deployment.workspaceId, workspaceId),
        eq(App.serverResourceId, serverId),
        isNull(App.deletedAt),
        or(gte(Deployment.finishedAt, since), gte(Deployment.startedAt, since)),
      ),
    )
    .orderBy(desc(Deployment.createdAt))
    .limit(200);
}

// App counts per workspace for the workspace switcher. Deleted apps do not count.
export async function appCountsByWorkspace(db: DbOrTx, workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: App.workspaceId, apps: count() })
    .from(App)
    .where(and(inArray(App.workspaceId, workspaceIds), isNull(App.deletedAt)))
    .groupBy(App.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.apps]));
}
