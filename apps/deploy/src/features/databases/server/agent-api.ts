import type { LoadedAppDeps } from "~/features/apps/server/app-deps";
import type { AppServerRow } from "~/features/apps/server/host-agent";
import type { AuditEventType } from "~/features/audit/audit";
import type {
  CommandEnvelope,
  HostCommandEnvelope,
  PollRequest,
  ResultRequest,
} from "~/features/databases/agent-protocol";
import type { AgentBinary } from "~/features/databases/server/agent-binary";
import type {
  CommandTarget,
  SecretBox,
} from "~/features/databases/server/agent-commands";
import type { DatabaseRow } from "~/features/databases/server/database-records";
import type { DbOrTx } from "~/platform/db";
import { and, eq, gt, ne } from "drizzle-orm";
import { ingestAppLogs } from "~/features/app-logs/server/ingest";
import {
  applyHostResult,
  authenticateHost,
  bootstrapHost,
  claimHostCommands,
  heartbeatHost,
  ingestDeploymentLog,
} from "~/features/apps/server/host-agent";
import { watchHostAgent } from "~/features/apps/server/host-security";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import {
  bootstrapRequestSchema,
  LONG_POLL_MS,
  pollRequestSchema,
  resultRequestSchema,
} from "~/features/databases/agent-protocol";
import { postgresEngine } from "~/features/databases/engines/postgres/postgres-engine";
import {
  claimCommands,
  hasPendingCommands,
  hasReadyCommands,
  recordCommandResult,
} from "~/features/databases/server/agent-commands";
import { createRateLimiter } from "~/features/databases/server/agent-rate-limit";
import { syncBackups } from "~/features/databases/server/database-records";
import {
  DatabaseRestore,
  DatabaseTestRestore,
  ManagedDatabase,
} from "~/features/databases/server/schema";
import { finishTestRestore } from "~/features/databases/server/test-restore";
import { generateToken, hashToken } from "~/platform/encryption";

export interface AgentApiResponse {
  status: number;
  body: unknown;
}

export interface AgentApiDeps {
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  secretBox: () => Promise<SecretBox>;
  agentBinary: () => Promise<AgentBinary | null>;
  // Git providers, secrets and the base URL for app servers. Loaded on use.
  appDeps: () => Promise<LoadedAppDeps>;
  longPollMs: number;
  checkEveryMs: number;
  limits: {
    bootstrap: (key: string) => boolean;
    poll: (key: string) => boolean;
    result: (key: string) => boolean;
    log: (key: string) => boolean;
    appLogs: (key: string) => boolean;
  };
}

type TestRestoreRow = typeof DatabaseTestRestore.$inferSelect;

type AgentIdentity =
  | { kind: "database"; database: DatabaseRow; tokenHash: string }
  | { kind: "test-restore"; testRestore: TestRestoreRow; tokenHash: string }
  | { kind: "host"; server: AppServerRow; tokenHash: string };

const UNAUTHORIZED: AgentApiResponse = {
  status: 401,
  body: { error: "unauthorized" },
};
const RATE_LIMITED: AgentApiResponse = {
  status: 429,
  body: { error: "rate_limited" },
};

function invalid(message: string): AgentApiResponse {
  return { status: 400, body: { error: "invalid_request", message } };
}

// Caddy in front of Dokkr sets X-Forwarded-For to the address it saw, and appends that address
// when a trusted proxy sent one. The last entry is Caddy's, so a client cannot spoof it.
export function clientIp(request: Request) {
  const last = request.headers
    .get("x-forwarded-for")
    ?.split(",")
    .at(-1)
    ?.trim();
  return last === undefined || last === "" ? "unknown" : last;
}

export function bearerToken(header: string | null) {
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token.length >= 20 && token.length <= 200 ? token : null;
}

export async function recordDatabaseEvent(
  db: DbOrTx,
  database: { id: string; name: string; workspaceId: string },
  type: AuditEventType,
  details: Record<string, unknown> = {},
) {
  await recordEvent(db, {
    workspaceId: database.workspaceId,
    actor: SYSTEM_AUDIT_ACTOR,
    type,
    subject: { type: "database", id: database.id, label: database.name },
    details,
  });
}

// Finds the agent by the hash of its long-lived token. Deleted databases and finished test restores lose access.
async function authenticate(
  db: DbOrTx,
  token: string,
): Promise<AgentIdentity | null> {
  const tokenHash = hashToken(token);
  const [database] = await db
    .select()
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.agentTokenHash, tokenHash),
        ne(ManagedDatabase.status, "deleted"),
      ),
    );
  if (database) return { kind: "database", database, tokenHash };
  const server = await authenticateHost(db, tokenHash);
  if (server) return { kind: "host", server, tokenHash };
  const [testRestore] = await db
    .select()
    .from(DatabaseTestRestore)
    .where(eq(DatabaseTestRestore.agentTokenHash, tokenHash));
  if (
    testRestore &&
    (testRestore.status === "scheduled" || testRestore.status === "running")
  ) {
    return { kind: "test-restore", testRestore, tokenHash };
  }
  return null;
}

function targetOf(identity: AgentIdentity): CommandTarget {
  switch (identity.kind) {
    case "database":
      return { databaseId: identity.database.id };
    case "test-restore":
      return { testRestoreId: identity.testRestore.id };
    case "host":
      return { appServerId: identity.server.id };
  }
}

export function createAgentApi(deps: AgentApiDeps) {
  // The one-time token from cloud-init becomes a long-lived token. Dokkr keeps only hashes of both.
  async function bootstrap(
    db: DbOrTx,
    input: { body: unknown; ip: string },
  ): Promise<AgentApiResponse> {
    if (!deps.limits.bootstrap(input.ip)) return RATE_LIMITED;
    const parsed = bootstrapRequestSchema.safeParse(input.body);
    if (!parsed.success) return invalid("Malformed bootstrap request.");
    const now = deps.now();
    const bootstrapHash = hashToken(parsed.data.bootstrapToken);
    const agentToken = generateToken("oat");
    const agentTokenHash = hashToken(agentToken);

    if (parsed.data.mode === "host") {
      const server = await bootstrapHost(db, {
        bootstrapHash,
        agentTokenHash,
        agentVersion: parsed.data.agentVersion,
        now,
      });
      if (!server) return UNAUTHORIZED;
    } else if (parsed.data.mode === "database") {
      const [database] = await db
        .update(ManagedDatabase)
        .set({
          agentTokenHash,
          bootstrapTokenHash: null,
          bootstrapExpiresAt: null,
          agentVersion: parsed.data.agentVersion,
          lastHeartbeatAt: now,
        })
        .where(
          and(
            eq(ManagedDatabase.bootstrapTokenHash, bootstrapHash),
            gt(ManagedDatabase.bootstrapExpiresAt, now),
            ne(ManagedDatabase.status, "deleted"),
          ),
        )
        .returning({
          id: ManagedDatabase.id,
          name: ManagedDatabase.name,
          workspaceId: ManagedDatabase.workspaceId,
        });
      if (!database) return UNAUTHORIZED;
      await recordEvent(db, {
        workspaceId: database.workspaceId,
        actor: SYSTEM_AUDIT_ACTOR,
        type: "agent.connected",
        subject: { type: "database", id: database.id, label: database.name },
        details: { agentVersion: parsed.data.agentVersion },
      });
    } else {
      const [testRestore] = await db
        .update(DatabaseTestRestore)
        .set({
          agentTokenHash,
          bootstrapTokenHash: null,
          bootstrapExpiresAt: null,
          lastHeartbeatAt: now,
        })
        .where(
          and(
            eq(DatabaseTestRestore.bootstrapTokenHash, bootstrapHash),
            gt(DatabaseTestRestore.bootstrapExpiresAt, now),
            eq(DatabaseTestRestore.status, "scheduled"),
          ),
        )
        .returning({ id: DatabaseTestRestore.id });
      if (!testRestore) return UNAUTHORIZED;
    }
    return { status: 200, body: { agentToken, pollIntervalMs: 1000 } };
  }

  async function heartbeatDatabase(
    db: DbOrTx,
    database: DatabaseRow,
    request: PollRequest,
  ) {
    const now = deps.now();
    const { metrics, setup } = request;
    const patch: Partial<typeof ManagedDatabase.$inferInsert> = {
      lastHeartbeatAt: now,
      agentVersion: request.agentVersion,
      agentSha256: request.binarySha256,
      setupState: `${setup.state}:${setup.step}`,
      ...(metrics ? { latestMetrics: metrics } : {}),
    };
    let event: AuditEventType | null = null;
    let eventDetails: Record<string, unknown> = {};
    if (
      setup.state === "failed" &&
      (database.status === "provisioning" || database.status === "restoring")
    ) {
      patch.status = "failed";
      patch.statusMessage = `Server setup failed at step "${setup.step}".`;
      event = "database.failed";
      eventDetails = { step: setup.step };
    } else if (setup.state === "done" && metrics) {
      const up = metrics.postgres.up;
      if (
        database.status === "provisioning" &&
        up &&
        !(await hasPendingCommands(db, { databaseId: database.id }))
      ) {
        patch.status = "available";
        patch.statusMessage = null;
        event = "database.available";
      } else if (database.status === "degraded" && up) {
        patch.status = "available";
        patch.statusMessage = null;
        event = "database.available";
      } else if (database.status === "available" && !up) {
        patch.status = "degraded";
        patch.statusMessage = "Postgres is not running.";
        event = "database.degraded";
      }
    }
    await db
      .update(ManagedDatabase)
      .set(patch)
      .where(eq(ManagedDatabase.id, database.id));
    if (event) await recordDatabaseEvent(db, database, event, eventDetails);
    if (metrics?.backup.info) {
      const timeline = postgresEngine.parseBackupInfo(metrics.backup.info);
      if (timeline) await syncBackups(db, database.id, timeline, now);
    }
  }

  async function heartbeatWorker(
    db: DbOrTx,
    testRestore: TestRestoreRow,
    request: PollRequest,
  ) {
    const now = deps.now();
    await db
      .update(DatabaseTestRestore)
      .set({
        lastHeartbeatAt: now,
        ...(testRestore.status === "scheduled"
          ? { status: "running" as const, startedAt: now }
          : {}),
      })
      .where(eq(DatabaseTestRestore.id, testRestore.id));
    if (request.setup.state === "failed") {
      await finishTestRestore(db, {
        testRestoreId: testRestore.id,
        checks: null,
        error: `Worker setup failed at step "${request.setup.step}".`,
        now,
      });
    }
  }

  // Host commands open their payload in features/apps: git deploys get a fresh clone token there.
  async function claimerOf(
    identity: AgentIdentity,
    hostProtocol: number | undefined,
  ): Promise<
    (
      db: DbOrTx,
      running: string[],
    ) => Promise<(CommandEnvelope | HostCommandEnvelope)[]>
  > {
    if (identity.kind === "host") {
      const loaded = await deps.appDeps();
      return (db, running) =>
        claimHostCommands(
          db,
          {
            appServerId: identity.server.id,
            running,
            now: deps.now(),
            hostProtocol,
          },
          loaded,
        );
    }
    const box = await deps.secretBox();
    const target = targetOf(identity);
    return (db, running) =>
      claimCommands(db, { target, running, now: deps.now() }, box);
  }

  async function poll(
    db: DbOrTx,
    input: { authorization: string | null; body: unknown; ip: string },
  ): Promise<AgentApiResponse> {
    const token = bearerToken(input.authorization);
    if (!token) return UNAUTHORIZED;
    const identity = await authenticate(db, token);
    if (!identity) return UNAUTHORIZED;
    if (!deps.limits.poll(identity.tokenHash)) return RATE_LIMITED;
    const parsed = pollRequestSchema.safeParse(input.body);
    if (!parsed.success) return invalid("Malformed poll request.");
    const request = parsed.data;
    const binary = await deps.agentBinary();
    if (identity.kind === "database")
      await heartbeatDatabase(db, identity.database, request);
    else if (identity.kind === "host") {
      await heartbeatHost(db, identity.server, request, deps.now());
      await watchHostAgent(db, {
        server: identity.server,
        ip: input.ip,
        security: request.hostMetrics?.security ?? null,
        servedAgentSha256: binary?.sha256 ?? null,
        now: deps.now(),
      });
    } else await heartbeatWorker(db, identity.testRestore, request);

    const update =
      binary && request.binarySha256 && binary.sha256 !== request.binarySha256
        ? { sha256: binary.sha256, path: "/api/agent/binary" }
        : null;
    let commands: (CommandEnvelope | HostCommandEnvelope)[] = [];
    if (request.setup.state === "done") {
      const target = targetOf(identity);
      const claim = await claimerOf(identity, request.hostProtocol);
      const deadline = deps.now().getTime() + deps.longPollMs;
      commands = await claim(db, request.running);
      while (commands.length === 0 && deps.now().getTime() < deadline) {
        await deps.sleep(deps.checkEveryMs);
        if (await hasReadyCommands(db, target)) {
          commands = await claim(db, request.running);
        }
      }
    }
    return { status: 200, body: { commands, update } };
  }

  async function result(
    db: DbOrTx,
    input: { authorization: string | null; body: unknown; ip: string },
  ): Promise<AgentApiResponse> {
    const token = bearerToken(input.authorization);
    if (!token) return UNAUTHORIZED;
    const identity = await authenticate(db, token);
    if (!identity) return UNAUTHORIZED;
    if (!deps.limits.result(identity.tokenHash)) return RATE_LIMITED;
    const parsed = resultRequestSchema.safeParse(input.body);
    if (!parsed.success) return invalid("Malformed result.");
    const now = deps.now();
    if (identity.kind === "host") {
      await watchHostAgent(db, {
        server: identity.server,
        ip: input.ip,
        security: null,
        servedAgentSha256: null,
        now,
      });
    }
    const row = await recordCommandResult(db, {
      target: targetOf(identity),
      result: parsed.data,
      now,
    });
    if (!row) return { status: 404, body: { error: "unknown_command" } };
    if (identity.kind === "host") {
      await applyHostResult(
        db,
        {
          server: identity.server,
          command: row,
          result: parsed.data,
          now,
        },
        await deps.appDeps(),
      );
    } else {
      await applyResult(db, identity, row.type, parsed.data, now);
    }
    return { status: 200, body: { ok: true } };
  }

  // Build, release and deploy logs from a host agent. Only host agents may call it.
  async function deploymentLog(
    db: DbOrTx,
    input: { authorization: string | null; body: unknown },
  ): Promise<AgentApiResponse> {
    const token = bearerToken(input.authorization);
    if (!token) return UNAUTHORIZED;
    const identity = await authenticate(db, token);
    if (identity?.kind !== "host") return UNAUTHORIZED;
    if (!deps.limits.log(identity.tokenHash)) return RATE_LIMITED;
    const ingested = await ingestDeploymentLog(db, {
      server: identity.server,
      body: input.body,
      now: deps.now(),
    });
    if (!ingested.ok) {
      return { status: ingested.status, body: { error: ingested.error } };
    }
    return { status: 200, body: { ok: true, stored: ingested.stored } };
  }

  async function appLogs(
    db: DbOrTx,
    input: { authorization: string | null; body: unknown },
  ): Promise<AgentApiResponse> {
    const token = bearerToken(input.authorization);
    if (!token) return UNAUTHORIZED;
    const identity = await authenticate(db, token);
    if (identity?.kind !== "host") return UNAUTHORIZED;
    if (!deps.limits.appLogs(identity.tokenHash)) return RATE_LIMITED;
    const ingested = await ingestAppLogs(db, {
      server: identity.server,
      body: input.body,
    });
    if (!ingested.ok) {
      return { status: ingested.status, body: { error: ingested.error } };
    }
    return { status: 200, body: { ok: true, stored: ingested.stored } };
  }

  return { bootstrap, poll, result, deploymentLog, appLogs };
}

// Follow-ups that change Dokkr's records once a command finished.
async function applyResult(
  db: DbOrTx,
  identity: AgentIdentity,
  type: string,
  result: ResultRequest,
  now: Date,
) {
  if (identity.kind === "host") return;
  if (identity.kind === "test-restore") {
    if (type !== "testRestore") return;
    await finishTestRestore(db, {
      testRestoreId: identity.testRestore.id,
      checks:
        result.ok && result.output.kind === "testRestore"
          ? result.output.checks
          : null,
      error: result.ok ? null : (result.error ?? "The test restore failed."),
      now,
    });
    return;
  }
  const { database } = identity;
  if (type !== "restore") return;
  const restoredBackup =
    result.output.kind === "restore" ? result.output.restoredBackup : null;
  await db
    .update(DatabaseRestore)
    .set({
      status: result.ok ? "done" : "failed",
      restoredBackup,
      error: result.ok ? null : result.error,
      finishedAt: now,
    })
    .where(eq(DatabaseRestore.targetDatabaseId, database.id));
  await db
    .update(ManagedDatabase)
    .set(
      result.ok
        ? { status: "available", statusMessage: null }
        : {
            status: "failed",
            statusMessage:
              "The restore failed. The original database is unchanged.",
          },
    )
    .where(eq(ManagedDatabase.id, database.id));
  await recordDatabaseEvent(
    db,
    database,
    result.ok ? "database.available" : "database.failed",
    {
      restore: true,
      restoredBackup,
    },
  );
}

export const defaultAgentApi = createAgentApi({
  now: () => new Date(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  secretBox: async () => {
    const { defaultSecretBox } =
      await import("~/features/databases/server/agent-commands");
    return defaultSecretBox();
  },
  agentBinary: async () => {
    const { agentBinaryFromEnv } =
      await import("~/features/databases/server/agent-binary");
    return agentBinaryFromEnv();
  },
  appDeps: async () => {
    const { loadAppDeps } = await import("~/features/apps/server/app-deps");
    const { defaultCloudDeps } =
      await import("~/features/cloud-resources/server/service");
    return loadAppDeps(defaultCloudDeps);
  },
  longPollMs: LONG_POLL_MS,
  checkEveryMs: 2000,
  limits: {
    bootstrap: createRateLimiter({ limit: 10, windowMs: 60_000 }),
    poll: createRateLimiter({ limit: 30, windowMs: 60_000 }),
    result: createRateLimiter({ limit: 60, windowMs: 60_000 }),
    // A build streams a batch every second or so.
    log: createRateLimiter({ limit: 600, windowMs: 60_000 }),
    // The agent sends app logs about once a second, sooner while it catches up.
    appLogs: createRateLimiter({ limit: 300, windowMs: 60_000 }),
  },
});
