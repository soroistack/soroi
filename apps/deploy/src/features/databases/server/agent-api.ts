import type { AuditEventType } from "~/features/audit/audit";
import type {
  CommandEnvelope,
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
  longPollMs: number;
  checkEveryMs: number;
  limits: {
    bootstrap: (key: string) => boolean;
    poll: (key: string) => boolean;
    result: (key: string) => boolean;
  };
}

type TestRestoreRow = typeof DatabaseTestRestore.$inferSelect;

type AgentIdentity =
  | { kind: "database"; database: DatabaseRow; tokenHash: string }
  | { kind: "test-restore"; testRestore: TestRestoreRow; tokenHash: string };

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

// The proxy in front of Orbit sets X-Forwarded-For. Only the rate limiter uses this.
export function clientIp(request: Request) {
  const first = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first === undefined || first === "" ? "unknown" : first;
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
  return identity.kind === "database"
    ? { databaseId: identity.database.id }
    : { testRestoreId: identity.testRestore.id };
}

export function createAgentApi(deps: AgentApiDeps) {
  // The one-time token from cloud-init becomes a long-lived token. Orbit keeps only hashes of both.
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

    if (parsed.data.mode === "database") {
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

  async function poll(
    db: DbOrTx,
    input: { authorization: string | null; body: unknown },
  ): Promise<AgentApiResponse> {
    const token = bearerToken(input.authorization);
    if (!token) return UNAUTHORIZED;
    const identity = await authenticate(db, token);
    if (!identity) return UNAUTHORIZED;
    if (!deps.limits.poll(identity.tokenHash)) return RATE_LIMITED;
    const parsed = pollRequestSchema.safeParse(input.body);
    if (!parsed.success) return invalid("Malformed poll request.");
    const request = parsed.data;
    if (identity.kind === "database")
      await heartbeatDatabase(db, identity.database, request);
    else await heartbeatWorker(db, identity.testRestore, request);

    const binary = await deps.agentBinary();
    const update =
      binary && request.binarySha256 && binary.sha256 !== request.binarySha256
        ? { sha256: binary.sha256, path: "/api/agent/binary" }
        : null;
    let commands: CommandEnvelope[] = [];
    if (request.setup.state === "done") {
      const target = targetOf(identity);
      const box = await deps.secretBox();
      const deadline = deps.now().getTime() + deps.longPollMs;
      commands = await claimCommands(
        db,
        { target, running: request.running, now: deps.now() },
        box,
      );
      while (commands.length === 0 && deps.now().getTime() < deadline) {
        await deps.sleep(deps.checkEveryMs);
        if (await hasReadyCommands(db, target)) {
          commands = await claimCommands(
            db,
            { target, running: request.running, now: deps.now() },
            box,
          );
        }
      }
    }
    return { status: 200, body: { commands, update } };
  }

  async function result(
    db: DbOrTx,
    input: { authorization: string | null; body: unknown },
  ): Promise<AgentApiResponse> {
    const token = bearerToken(input.authorization);
    if (!token) return UNAUTHORIZED;
    const identity = await authenticate(db, token);
    if (!identity) return UNAUTHORIZED;
    if (!deps.limits.result(identity.tokenHash)) return RATE_LIMITED;
    const parsed = resultRequestSchema.safeParse(input.body);
    if (!parsed.success) return invalid("Malformed result.");
    const now = deps.now();
    const row = await recordCommandResult(db, {
      target: targetOf(identity),
      result: parsed.data,
      now,
    });
    if (!row) return { status: 404, body: { error: "unknown_command" } };
    await applyResult(db, identity, row.type, parsed.data, now);
    return { status: 200, body: { ok: true } };
  }

  return { bootstrap, poll, result };
}

// Follow-ups that change Orbit's records once a command finished.
async function applyResult(
  db: DbOrTx,
  identity: AgentIdentity,
  type: string,
  result: ResultRequest,
  now: Date,
) {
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
  longPollMs: LONG_POLL_MS,
  checkEveryMs: 2000,
  limits: {
    bootstrap: createRateLimiter({ limit: 10, windowMs: 60_000 }),
    poll: createRateLimiter({ limit: 30, windowMs: 60_000 }),
    result: createRateLimiter({ limit: 60, windowMs: 60_000 }),
  },
});
