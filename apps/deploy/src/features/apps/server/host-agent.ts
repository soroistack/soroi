import type { HostMetrics } from "~/features/apps/host-protocol";
import type { LoadedAppDeps } from "~/features/apps/server/app-deps";
import type {
  HostCommandEnvelope,
  PollRequest,
  ResultRequest,
} from "~/features/databases/agent-protocol";
import type { DbOrTx } from "~/platform/db";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { HOST_COMMAND_TYPES } from "~/features/apps/apps";
import { KEEP_IMAGES_PER_APP } from "~/features/apps/engine/host-runtime";
import {
  deploymentLogRequestSchema,
  HOST_PROTOCOL_VERSION,
} from "~/features/apps/host-protocol";
import { statusForLogStream } from "~/features/apps/server/deployment-state";
import {
  finishDeployment,
  markReleasing,
  reportDeployments,
} from "~/features/apps/server/deployments";
import { mintCloneToken } from "~/features/apps/server/git-access";
import {
  deploymentIdOf,
  needsCloneToken,
  openHostCommand,
  sealHostCommand,
} from "~/features/apps/server/host-commands";
import {
  App,
  AppServer,
  AppServerMetricSample,
  Deployment,
  DeploymentLog,
} from "~/features/apps/server/schema";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import {
  claimCommandRows,
  enqueueSealedCommand,
  failCommand,
  hasPendingCommands,
} from "~/features/databases/server/agent-commands";

export type AppServerRow = typeof AppServer.$inferSelect;

// One sample per server this often. 288 rows a day per server.
export const SAMPLE_EVERY_MS = 5 * 60 * 1000;
export const SAMPLE_RETENTION_MS = 8 * 24 * 60 * 60 * 1000;
// Logs kept per deployment. Later chunks are dropped and the deployment is marked truncated.
export const MAX_LOG_BYTES_PER_DEPLOYMENT = 2 * 1024 * 1024;

export async function authenticateHost(db: DbOrTx, tokenHash: string) {
  const [row] = await db
    .select()
    .from(AppServer)
    .where(eq(AppServer.agentTokenHash, tokenHash));
  return row ?? null;
}

// The one-time token from cloud-init becomes a long-lived token. Dokkr keeps only hashes.
export async function bootstrapHost(
  db: DbOrTx,
  input: {
    bootstrapHash: string;
    agentTokenHash: string;
    agentVersion: string;
    now: Date;
  },
) {
  const [row] = await db
    .update(AppServer)
    .set({
      agentTokenHash: input.agentTokenHash,
      bootstrapTokenHash: null,
      bootstrapExpiresAt: null,
      agentVersion: input.agentVersion,
      lastHeartbeatAt: input.now,
    })
    .where(
      and(
        eq(AppServer.bootstrapTokenHash, input.bootstrapHash),
        gt(AppServer.bootstrapExpiresAt, input.now),
      ),
    )
    .returning({
      id: AppServer.id,
      workspaceId: AppServer.workspaceId,
      serverResourceId: AppServer.serverResourceId,
    });
  if (!row) return null;
  await recordEvent(db, {
    workspaceId: row.workspaceId,
    actor: SYSTEM_AUDIT_ACTOR,
    type: "agent.connected",
    subject: { type: "server", id: row.serverResourceId, label: "app server" },
    details: { agentVersion: input.agentVersion, mode: "host" },
  });
  return row;
}

function sampleOf(metrics: HostMetrics) {
  return {
    cpuPercent: metrics.cpuPercent,
    memoryUsedBytes: metrics.memoryUsedBytes,
    memoryTotalBytes: metrics.memoryTotalBytes,
    diskUsedBytes: metrics.diskUsedBytes,
    diskTotalBytes: metrics.diskTotalBytes,
    diskFreeBytes: metrics.diskFreeBytes ?? null,
    apps: metrics.apps.map((app) => ({
      appSlug: app.appSlug,
      cpuPercent: app.cpuPercent,
      memoryBytes: app.memoryBytes,
      memoryLimitBytes: app.memoryLimitBytes,
    })),
  };
}

export async function heartbeatHost(
  db: DbOrTx,
  server: AppServerRow,
  request: PollRequest,
  now: Date,
) {
  // Security facts go to watchHostAgent and are not kept with the metrics.
  const reported = request.hostMetrics
    ? { ...request.hostMetrics, security: undefined }
    : null;
  // The raw backup list is large and only arrives every few minutes. The shared Postgres keeps it parsed.
  const metrics = reported?.postgres
    ? {
        ...reported,
        postgres: { ...reported.postgres, backupInfo: undefined },
      }
    : reported;
  const patch: Partial<typeof AppServer.$inferInsert> = {
    lastHeartbeatAt: now,
    agentVersion: request.agentVersion,
    hostProtocol: request.hostProtocol ?? 1,
    agentSha256: request.binarySha256,
    setupState: `${request.setup.state}:${request.setup.step}`,
    ...(metrics ? { latestMetrics: metrics } : {}),
  };
  if (request.setup.state === "failed" && server.status === "provisioning") {
    patch.status = "failed";
    patch.statusMessage = `Server setup failed at step "${request.setup.step}".`;
  } else if (request.setup.state === "done" && server.status !== "ready") {
    patch.status = "ready";
    patch.statusMessage = null;
  }
  const sampleDue =
    metrics !== null &&
    (server.lastSampleAt === null ||
      now.getTime() - server.lastSampleAt.getTime() >= SAMPLE_EVERY_MS);
  if (sampleDue) patch.lastSampleAt = now;
  await db.update(AppServer).set(patch).where(eq(AppServer.id, server.id));
  if (sampleDue) {
    await db
      .insert(AppServerMetricSample)
      .values({ appServerId: server.id, at: now, ...sampleOf(metrics) });
  }
  if (reported?.postgres) {
    const { recordPostgresMetrics } =
      await import("~/features/app-databases/server/service");
    await recordPostgresMetrics(db, {
      appServerId: server.id,
      metrics: reported.postgres,
      now,
    });
  }
}

export function hasPendingHostCommands(db: DbOrTx, appServerId: string) {
  return hasPendingCommands(db, { appServerId });
}

// One unknown command fails an old agent's whole poll. Dokkr keeps every command queued until
// the agent updated itself to this Dokkr's host protocol.
export function heldBackTypes(hostProtocol: number | undefined) {
  return (hostProtocol ?? 1) < HOST_PROTOCOL_VERSION
    ? [...HOST_COMMAND_TYPES]
    : [];
}

// Hands commands to the host agent. Git deploys get a fresh clone token here, so the token
// exists only in this response. A deploy whose token cannot be minted fails at once.
export async function claimHostCommands(
  db: DbOrTx,
  input: {
    appServerId: string;
    running: string[];
    now: Date;
    hostProtocol?: number;
  },
  loaded: LoadedAppDeps,
): Promise<HostCommandEnvelope[]> {
  const rows = await claimCommandRows(db, {
    target: { appServerId: input.appServerId },
    running: input.running,
    now: input.now,
    skipTypes: heldBackTypes(input.hostProtocol),
  });
  const envelopes: HostCommandEnvelope[] = [];
  for (const row of rows) {
    let cloneToken: string | null = null;
    if (needsCloneToken(row.payload)) {
      try {
        cloneToken = await cloneTokenFor(db, row.payload, loaded);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Soroi Deploy could not get access to the repository.";
        await failCommand(db, {
          commandId: row.id,
          error: message,
          now: input.now,
        });
        await settleDeploy(
          db,
          {
            commandId: row.id,
            ok: false,
            error: message,
            image: null,
            imageDigest: null,
          },
          loaded,
          input.now,
        );
        continue;
      }
    }
    envelopes.push({
      id: row.id,
      command: openHostCommand(row.payload, loaded.box, cloneToken),
    });
  }
  return envelopes;
}

async function cloneTokenFor(
  db: DbOrTx,
  payload: Record<string, unknown>,
  loaded: LoadedAppDeps,
) {
  const deploymentId = deploymentIdOf(payload);
  if (!deploymentId) throw new Error("The deploy command has no deployment.");
  const [row] = await db
    .select({
      workspaceId: App.workspaceId,
      gitConnectionId: App.gitConnectionId,
      repoId: App.repoId,
      repoFullName: App.repoFullName,
    })
    .from(Deployment)
    .innerJoin(App, eq(App.id, Deployment.appId))
    .where(eq(Deployment.id, deploymentId));
  if (!row) throw new Error("The deployment is gone.");
  return mintCloneToken(db, row, loaded);
}

async function settleDeploy(
  db: DbOrTx,
  result: Parameters<typeof finishDeployment>[1],
  loaded: LoadedAppDeps,
  now: Date,
) {
  const outcome = await finishDeployment(db, result, { box: loaded.box, now });
  if (!outcome) return;
  const appServerId = outcome.app.appServerId;
  // A failed build leaves dangling layers and build cache. The agent drops the failed image
  // itself, so the prune never counts it among the images it keeps.
  const finished = outcome.changed.some(
    (row) => row.status === "live" || row.status === "failed",
  );
  if (appServerId && finished) {
    await queueImagePrune(db, appServerId, loaded);
  }
  await reportDeployments(db, outcome.app, outcome.changed, loaded);
}

// One queued prune per server is enough: it covers every app on it.
export async function queueImagePrune(
  db: DbOrTx,
  appServerId: string,
  loaded: Pick<LoadedAppDeps, "box">,
) {
  if (await hasPendingCommands(db, { appServerId }, ["pruneImages"])) return;
  await enqueueSealedCommand(db, {
    target: { appServerId },
    type: "pruneImages",
    payload: sealHostCommand(
      { type: "pruneImages", keepPerApp: KEEP_IMAGES_PER_APP },
      loaded.box,
    ),
  });
}

async function appBySlug(db: DbOrTx, appServerId: string, slug: unknown) {
  if (typeof slug !== "string") return null;
  const [app] = await db
    .select({ id: App.id, currentDeploymentId: App.currentDeploymentId })
    .from(App)
    .where(
      and(
        eq(App.appServerId, appServerId),
        eq(App.slug, slug),
        isNull(App.deletedAt),
      ),
    );
  return app ?? null;
}

// Follow-ups once a host command finished. An app move that waited for it takes its next step.
// A move error never fails the result: the moves job tries again.
export async function applyHostResult(
  db: DbOrTx,
  input: Parameters<typeof applyCommandResult>[1],
  loaded: LoadedAppDeps,
) {
  await applyCommandResult(db, input, loaded);
  try {
    const { advanceMovesAfter } =
      await import("~/features/apps/server/app-move");
    await advanceMovesAfter(
      db,
      { commandId: input.command.id, appServerId: input.server.id },
      { loaded },
    );
  } catch (error) {
    console.error(
      `[dokkr] App move after command ${input.command.id}: ${error instanceof Error ? error.message : "error"}`,
    );
  }
}

async function applyCommandResult(
  db: DbOrTx,
  input: {
    server: AppServerRow;
    command: { id: string; type: string; payload: Record<string, unknown> };
    result: ResultRequest;
    now: Date;
  },
  loaded: LoadedAppDeps,
) {
  const { command, result } = input;
  switch (command.type) {
    case "deployApp":
    case "rollbackApp": {
      const output = result.output.kind === "deploy" ? result.output : null;
      await settleDeploy(
        db,
        {
          commandId: command.id,
          ok: result.ok,
          error: result.error,
          image: output?.image ?? null,
          imageDigest: output?.imageDigest ?? null,
          buildKind: output?.buildKind ?? null,
          runtimes: output?.runtimes ?? null,
        },
        loaded,
        input.now,
      );
      return;
    }
    case "stopApp":
    case "restartApp": {
      if (!result.ok) return;
      const app = await appBySlug(db, input.server.id, command.payload.appSlug);
      if (!app) return;
      await db
        .update(App)
        .set({
          status:
            command.type === "stopApp"
              ? "stopped"
              : app.currentDeploymentId
                ? "live"
                : "new",
        })
        .where(eq(App.id, app.id));
      return;
    }
    case "uploadAppData": {
      const { recordDataCopyResults } =
        await import("~/features/offsite-backups/server/service");
      await recordDataCopyResults(db, {
        commandId: command.id,
        appServerId: input.server.id,
        ok: result.ok,
        error: result.error,
        output: result.output,
        now: input.now,
      });
      return;
    }
    default: {
      const { applyPostgresResult } =
        await import("~/features/app-databases/server/service");
      await applyPostgresResult(db, {
        appServerId: input.server.id,
        command,
        ok: result.ok,
        error: result.error,
        output: result.output,
        now: input.now,
      });
      return;
    }
  }
}

export type LogIngestResult =
  | { ok: true; stored: boolean }
  | { ok: false; status: 400 | 404; error: string };

// POST /api/agent/deployment-log. The deployment must run on the calling server.
// Duplicates (same stream and seq) are dropped. Each deployment keeps at most MAX_LOG_BYTES_PER_DEPLOYMENT.
export async function ingestDeploymentLog(
  db: DbOrTx,
  input: { server: AppServerRow; body: unknown; now: Date },
): Promise<LogIngestResult> {
  const parsed = deploymentLogRequestSchema.safeParse(input.body);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Malformed log chunk." };
  }
  const chunk = parsed.data;
  const [deployment] = await db
    .select({
      id: Deployment.id,
      logBytes: Deployment.logBytes,
      logTruncated: Deployment.logTruncated,
    })
    .from(Deployment)
    .innerJoin(App, eq(App.id, Deployment.appId))
    .where(
      and(
        eq(Deployment.id, chunk.deploymentId),
        eq(App.appServerId, input.server.id),
      ),
    );
  if (!deployment)
    return { ok: false, status: 404, error: "unknown_deployment" };

  const bytes = chunk.lines.reduce(
    (sum, line) => sum + Buffer.byteLength(line, "utf8") + 1,
    0,
  );
  const next = statusForLogStream(chunk.stream);
  if (next) await markReleasing(db, deployment.id);
  if (deployment.logTruncated) return { ok: true, stored: false };

  const overCap = deployment.logBytes + bytes > MAX_LOG_BYTES_PER_DEPLOYMENT;
  const lines = overCap
    ? [
        "[Soroi Deploy] The log is longer than Soroi Deploy keeps. Later lines are not stored.",
      ]
    : chunk.lines;
  const inserted = await db
    .insert(DeploymentLog)
    .values({
      deploymentId: deployment.id,
      stream: chunk.stream,
      seq: chunk.seq,
      lines,
      createdAt: input.now,
    })
    .onConflictDoNothing()
    .returning({ id: DeploymentLog.id });
  if (inserted.length === 0) return { ok: true, stored: false };
  await db
    .update(Deployment)
    .set(
      overCap
        ? { logTruncated: true }
        : { logBytes: sql`${Deployment.logBytes} + ${bytes}` },
    )
    .where(eq(Deployment.id, deployment.id));
  return { ok: true, stored: !overCap };
}

export async function pruneMetricSamples(db: DbOrTx, now: Date) {
  await db
    .delete(AppServerMetricSample)
    .where(
      lt(
        AppServerMetricSample.at,
        new Date(now.getTime() - SAMPLE_RETENTION_MS),
      ),
    );
}
