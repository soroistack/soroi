import type { TestRestoreCheck } from "~/features/databases/agent-protocol";
import type { DatabaseDeps } from "~/features/databases/server/provisioning";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
} from "drizzle-orm";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import {
  ensureSystemFirewall,
  getResourceProvider,
  LABEL_MANAGED,
  LABEL_SYSTEM,
  markGone,
  recordResource,
} from "~/features/cloud-resources/server/service";
import { SENTINEL_INTERVAL_MS } from "~/features/databases/agent-protocol";
import { postgresEngine } from "~/features/databases/engines/postgres/postgres-engine";
import { enqueueCommand } from "~/features/databases/server/agent-commands";
import { backupTimeline } from "~/features/databases/server/database-records";
import {
  BOOTSTRAP_TOKEN_TTL_MS,
  DATABASE_IMAGE,
  loadDeps,
  sourceRepoConfig,
} from "~/features/databases/server/provisioning";
import {
  DatabaseTestRestore,
  ManagedDatabase,
} from "~/features/databases/server/schema";
import { generateToken, hashToken } from "~/platform/encryption";
import { hasHetznerCode } from "~/providers/hetzner/errors";

export const TEST_RESTORE_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
// A database gets its first test restore once it has a day of history.
const FIRST_TEST_AFTER_MS = 24 * 60 * 60 * 1000;
const RUNNING_TIMEOUT_MS = 8 * 60 * 60 * 1000;
const BOOT_TIMEOUT_MS = 60 * 60 * 1000;
// The newest sentinel before the target is at most one interval old. Archive delay adds another.
const PITR_TOLERANCE_MS = 3 * SENTINEL_INTERVAL_MS;
// Workers restore onto their own disk. These x86 types have 40, 80, 160 and 240 GB.
const WORKER_TYPES = [
  { name: "cx23", diskGb: 40 },
  { name: "cx33", diskGb: 80 },
  { name: "cx43", diskGb: 160 },
  { name: "cx53", diskGb: 240 },
];

type DatabaseRow = typeof ManagedDatabase.$inferSelect;
type TestRestoreRow = typeof DatabaseTestRestore.$inferSelect;

// Two restores fit on the worker's disk with room for WAL replay.
export function workerTypeFor(dataBytes: number) {
  const neededGb = (dataBytes / 1024 ** 3) * 2.5 + 10;
  return WORKER_TYPES.find((type) => type.diskGb >= neededGb) ?? null;
}

// A random point inside the recoverable window, away from its newest edge so the WAL is archived.
export function pickTargetTime(
  window: { earliest: string; latest: string },
  random = Math.random,
) {
  const start = new Date(window.earliest).getTime();
  const end = new Date(window.latest).getTime() - 10 * 60 * 1000;
  if (end <= start) return null;
  return new Date(start + Math.floor(random() * (end - start))).toISOString();
}

// Judges the worker's report. The agent checks integrity; Dokkr checks that each restore reached its target.
export function judgeTestRestore(input: {
  checks: TestRestoreCheck[] | null;
  error: string | null;
  targetTime: Date | null;
  expectedMinSentinelSeq: number | null;
}): { passed: boolean; reason: string | null } {
  if (input.error) return { passed: false, reason: input.error };
  if (!input.checks || input.checks.length === 0) {
    return { passed: false, reason: "The worker reported no checks." };
  }
  for (const check of input.checks) {
    if (!check.ok)
      return {
        passed: false,
        reason: `${check.name}: ${check.error ?? "failed"}`,
      };
    if (check.target.type === "time" && check.sentinel?.maxWrittenAt) {
      const target = new Date(check.target.time).getTime();
      const written = new Date(check.sentinel.maxWrittenAt).getTime();
      if (written > target) {
        return {
          passed: false,
          reason: `${check.name}: the restore went past its target time.`,
        };
      }
      if (target - written > PITR_TOLERANCE_MS) {
        return {
          passed: false,
          reason: `${check.name}: the restore stopped short of its target time.`,
        };
      }
    }
    if (
      check.target.type === "latest" &&
      input.expectedMinSentinelSeq !== null &&
      (check.sentinel?.maxSeq ?? 0) < input.expectedMinSentinelSeq
    ) {
      return {
        passed: false,
        reason: `${check.name}: the latest restore misses recent writes.`,
      };
    }
  }
  return { passed: true, reason: null };
}

// Records the outcome and an audit event. The test-restore job deletes the worker afterwards.
export async function finishTestRestore(
  db: DbOrTx,
  input: {
    testRestoreId: string;
    checks: TestRestoreCheck[] | null;
    error: string | null;
    now: Date;
  },
) {
  const [row] = await db
    .select()
    .from(DatabaseTestRestore)
    .where(eq(DatabaseTestRestore.id, input.testRestoreId));
  if (!row || row.status === "passed" || row.status === "failed") return null;
  const verdict = judgeTestRestore({
    checks: input.checks,
    error: input.error,
    targetTime: row.targetTime,
    expectedMinSentinelSeq: row.expectedMinSentinelSeq,
  });
  const counts = (input.checks ?? []).flatMap((check) => check.tableCounts);
  const [updated] = await db
    .update(DatabaseTestRestore)
    .set({
      status: verdict.passed ? "passed" : "failed",
      checks: input.checks,
      checkedTables: counts.length,
      checkedRows: counts.reduce((sum, entry) => sum + entry.rows, 0),
      error: verdict.reason,
      finishedAt: input.now,
      agentTokenHash: null,
    })
    .where(
      and(
        eq(DatabaseTestRestore.id, row.id),
        inArray(DatabaseTestRestore.status, ["scheduled", "running"]),
      ),
    )
    .returning();
  if (!updated) return null;
  const [database] = await db
    .update(ManagedDatabase)
    .set({ lastTestRestoreAt: input.now })
    .where(eq(ManagedDatabase.id, row.databaseId))
    .returning({
      id: ManagedDatabase.id,
      name: ManagedDatabase.name,
      workspaceId: ManagedDatabase.workspaceId,
    });
  if (database) {
    await recordEvent(db, {
      workspaceId: database.workspaceId,
      actor: SYSTEM_AUDIT_ACTOR,
      type: verdict.passed
        ? "database.test_restore_passed"
        : "database.test_restore_failed",
      subject: { type: "database", id: database.id, label: database.name },
      details: {
        testRestoreId: row.id,
        reason: verdict.reason,
        targetTime: row.targetTime?.toISOString() ?? null,
        checkedTables: updated.checkedTables,
        checkedRows: updated.checkedRows,
      },
    });
  }
  if (!verdict.passed) {
    console.error(
      `Test restore ${row.id} of database ${row.databaseId} failed: ${verdict.reason}`,
    );
  }
  return updated;
}

// Databases that are due: available, old enough, and not tested in the last week.
export async function dueDatabases(db: DbOrTx, now: Date) {
  const weekAgo = new Date(now.getTime() - TEST_RESTORE_INTERVAL_MS);
  const dayAgo = new Date(now.getTime() - FIRST_TEST_AFTER_MS);
  const candidates = await db
    .select()
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.status, "available"),
        lt(ManagedDatabase.createdAt, dayAgo),
        or(
          isNull(ManagedDatabase.lastTestRestoreAt),
          lt(ManagedDatabase.lastTestRestoreAt, weekAgo),
        ),
      ),
    )
    .orderBy(asc(ManagedDatabase.lastTestRestoreAt))
    .limit(20);
  if (candidates.length === 0) return [];
  const open = await db
    .select({ databaseId: DatabaseTestRestore.databaseId })
    .from(DatabaseTestRestore)
    .where(
      and(
        inArray(
          DatabaseTestRestore.databaseId,
          candidates.map((row) => row.id),
        ),
        inArray(DatabaseTestRestore.status, ["scheduled", "running"]),
      ),
    );
  const busy = new Set(open.map((row) => row.databaseId));
  return candidates.filter((row) => !busy.has(row.id));
}

// Dokkr pays for workers. They run in the operator project when there is one, else in the database's project.
async function workerProjectFor(db: DbOrTx, database: DatabaseRow) {
  const { listProjects } =
    await import("~/features/project-pool/server/service");
  const projects = await listProjects(db);
  return (
    projects.find((project) => project.purpose === "operator")?.id ??
    database.hetznerProjectId
  );
}

// Creates the test-restore row and its worker server, and queues the testRestore command.
export async function startTestRestore(
  db: DbOrTx,
  database: DatabaseRow,
  deps: DatabaseDeps,
  now: Date,
  random = Math.random,
) {
  const timeline = await backupTimeline(db, database);
  if (!timeline.window)
    return { ok: false as const, reason: "no_backups" as const };
  const dataBytes = (database.latestMetrics?.postgres.databases ?? []).reduce(
    (sum, entry) => sum + entry.sizeBytes,
    0,
  );
  const workerType = workerTypeFor(dataBytes);
  if (!workerType) return { ok: false as const, reason: "too_large" as const };
  const targetTime = pickTargetTime(timeline.window, random);
  const sentinel = database.latestMetrics?.sentinel ?? null;
  const loaded = await loadDeps(deps);
  const bootstrapToken = generateToken("otr");
  const projectId = await workerProjectFor(db, database);
  const [row] = await db
    .insert(DatabaseTestRestore)
    .values({
      databaseId: database.id,
      status: "scheduled",
      targetTime: targetTime ? new Date(targetTime) : null,
      workerProjectId: projectId,
      bootstrapTokenHash: hashToken(bootstrapToken),
      bootstrapExpiresAt: new Date(now.getTime() + BOOTSTRAP_TOKEN_TTL_MS),
      // Allow for writes that were not archived yet when the sentinel was reported.
      expectedMinSentinelSeq: sentinel ? Math.max(0, sentinel.seq - 3) : null,
      scheduledAt: now,
    })
    .returning();
  if (!row) throw new Error("Test restore insert returned no row.");

  await enqueueCommand(
    db,
    {
      target: { testRestoreId: row.id },
      command: {
        type: "testRestore",
        sourceRepoConfig: sourceRepoConfig(loaded, database),
        sourceStanza: postgresEngine.backupSetName,
        targets: [
          { name: "latest", target: { type: "latest" } },
          ...(targetTime
            ? [
                {
                  name: "point-in-time",
                  target: { type: "time" as const, time: targetTime },
                },
              ]
            : []),
        ],
      },
    },
    loaded.box,
  );

  try {
    const providers = await deps.providers(db, projectId, "background");
    const egress = await ensureSystemFirewall(db, projectId, deps);
    const userData = postgresEngine.renderUserData({
      role: "test-restore",
      baseUrl: loaded.baseUrl,
      bootstrapToken,
      agentSha256: loaded.agentBinary?.sha256 ?? "0".repeat(64),
      pgVersion: database.version,
      stanza: postgresEngine.backupSetName,
      server: { memoryGb: 4, cores: 2 },
      volumeId: null,
      privateNetworkCidr: null,
      publicAccess: false,
      allowedCidrs: [],
      pgbackrestConfig: null,
    });
    // The egress firewall has no inbound rules, so it also blocks every inbound connection.
    const created = await providers.cloud.createServer({
      name: `dokkr-test-restore-${row.id.slice(0, 8)}`,
      serverType: workerType.name,
      image: DATABASE_IMAGE,
      location: database.location,
      userData,
      labels: { [LABEL_SYSTEM]: "test-restore", [LABEL_MANAGED]: "true" },
      firewallIds: [egress.firewallId],
      startAfterCreate: true,
      publicNet: { enableIpv4: true, enableIpv6: true },
    });
    const resource = await recordResource(db, {
      workspaceId: null,
      projectId,
      kind: "server",
      data: created.server,
    });
    await db
      .update(DatabaseTestRestore)
      .set({ workerResourceId: resource.id })
      .where(eq(DatabaseTestRestore.id, row.id));
    return { ok: true as const, testRestoreId: row.id };
  } catch (error) {
    await finishTestRestore(db, {
      testRestoreId: row.id,
      checks: null,
      error: "Soroi Deploy could not create the test-restore worker.",
      now,
    });
    throw new Error(`Test restore worker for ${database.id} failed.`, {
      cause: error,
    });
  }
}

// Deletes the workers of finished test restores and fails the ones that hang.
export async function cleanUpTestRestores(
  db: DbOrTx,
  deps: DatabaseDeps,
  now: Date,
) {
  const stuck = await db
    .select()
    .from(DatabaseTestRestore)
    .where(
      or(
        and(
          eq(DatabaseTestRestore.status, "running"),
          lt(
            DatabaseTestRestore.startedAt,
            new Date(now.getTime() - RUNNING_TIMEOUT_MS),
          ),
        ),
        and(
          eq(DatabaseTestRestore.status, "scheduled"),
          lt(
            DatabaseTestRestore.scheduledAt,
            new Date(now.getTime() - BOOT_TIMEOUT_MS),
          ),
        ),
      ),
    );
  for (const row of stuck) {
    await finishTestRestore(db, {
      testRestoreId: row.id,
      checks: null,
      error:
        row.status === "running"
          ? "The test restore took too long."
          : "The worker never reported in.",
      now,
    });
  }
  const finished = await db
    .select()
    .from(DatabaseTestRestore)
    .where(
      and(
        inArray(DatabaseTestRestore.status, ["passed", "failed"]),
        isNull(DatabaseTestRestore.workerDeletedAt),
        isNotNull(DatabaseTestRestore.workerResourceId),
      ),
    )
    .orderBy(desc(DatabaseTestRestore.finishedAt))
    .limit(20);
  for (const row of finished) await deleteWorker(db, row, deps, now);
}

async function deleteWorker(
  db: DbOrTx,
  row: TestRestoreRow,
  deps: DatabaseDeps,
  now: Date,
) {
  const { CloudResource } =
    await import("~/features/cloud-resources/server/schema");
  if (!row.workerResourceId) return;
  const [server] = await db
    .select({
      id: CloudResource.id,
      hetznerId: CloudResource.hetznerId,
      hetznerProjectId: CloudResource.hetznerProjectId,
    })
    .from(CloudResource)
    .where(
      and(
        eq(CloudResource.id, row.workerResourceId),
        isNull(CloudResource.workspaceId),
      ),
    );
  if (server) {
    const provider = await getResourceProvider(db, server, deps);
    try {
      await provider.deleteServer(Number(server.hetznerId));
    } catch (error) {
      if (!hasHetznerCode(error, "not_found")) throw error;
    }
    await markGone(db, server.id);
  }
  await db
    .update(DatabaseTestRestore)
    .set({ workerDeletedAt: now })
    .where(eq(DatabaseTestRestore.id, row.id));
}

export async function listTestRestores(
  db: DbOrTx,
  databaseId: string,
  limit = 20,
) {
  return db
    .select({
      id: DatabaseTestRestore.id,
      status: DatabaseTestRestore.status,
      targetTime: DatabaseTestRestore.targetTime,
      checks: DatabaseTestRestore.checks,
      checkedTables: DatabaseTestRestore.checkedTables,
      checkedRows: DatabaseTestRestore.checkedRows,
      error: DatabaseTestRestore.error,
      scheduledAt: DatabaseTestRestore.scheduledAt,
      startedAt: DatabaseTestRestore.startedAt,
      finishedAt: DatabaseTestRestore.finishedAt,
    })
    .from(DatabaseTestRestore)
    .where(eq(DatabaseTestRestore.databaseId, databaseId))
    .orderBy(desc(DatabaseTestRestore.scheduledAt))
    .limit(limit);
}
