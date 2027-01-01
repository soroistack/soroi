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
import { postgresEngine } from "~/features/databases/engines/postgres/postgres-engine";
import { enqueueCommand } from "~/features/databases/server/agent-commands";
import {
  requireOffsite,
  restorableBackups,
  restoreSourceOf,
} from "~/features/databases/server/database-backups";
import {
  BOOTSTRAP_TOKEN_TTL_MS,
  DATABASE_IMAGE,
  loadDeps,
} from "~/features/databases/server/provisioning";
import {
  DatabaseBackup,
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
// Workers restore onto their own disk. These x86 types have 40, 80, 160 and 240 GB.
const WORKER_TYPES = [
  { name: "cx23", diskGb: 40 },
  { name: "cx33", diskGb: 80 },
  { name: "cx43", diskGb: 160 },
  { name: "cx53", diskGb: 240 },
];

type DatabaseRow = typeof ManagedDatabase.$inferSelect;
type TestRestoreRow = typeof DatabaseTestRestore.$inferSelect;

// The encrypted copy and the restored cluster both fit on the worker's disk.
export function workerTypeFor(dataBytes: number) {
  const neededGb = (dataBytes / 1024 ** 3) * 2.5 + 10;
  return WORKER_TYPES.find((type) => type.diskGb >= neededGb) ?? null;
}

// Records the outcome and an audit event. The test-restore job deletes the worker afterwards.
export async function finishTestRestore(
  db: DbOrTx,
  input: {
    testRestoreId: string;
    counts: { tables: number; rows: number } | null;
    error: string | null;
    now: Date;
  },
) {
  const [row] = await db
    .select()
    .from(DatabaseTestRestore)
    .where(eq(DatabaseTestRestore.id, input.testRestoreId));
  if (!row || row.status === "passed" || row.status === "failed") return null;
  const passed = input.counts !== null && input.error === null;
  const reason = passed ? null : (input.error ?? "The worker sent no result.");
  const [updated] = await db
    .update(DatabaseTestRestore)
    .set({
      status: passed ? "passed" : "failed",
      checkedTables: input.counts?.tables ?? null,
      checkedRows: input.counts?.rows ?? null,
      error: reason,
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
      type: passed
        ? "database.test_restore_passed"
        : "database.test_restore_failed",
      subject: { type: "database", id: database.id, label: database.name },
      details: {
        testRestoreId: row.id,
        reason,
        checkedTables: updated.checkedTables,
        checkedRows: updated.checkedRows,
      },
    });
  }
  if (!passed) {
    console.error(
      `Test restore ${row.id} of database ${row.databaseId} failed: ${reason}`,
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
) {
  const [backup] = await restorableBackups(db, database.id, now);
  if (!backup) return { ok: false as const, reason: "no_backups" as const };
  const dataBytes = (database.latestMetrics?.postgres.databases ?? []).reduce(
    (sum, entry) => sum + entry.sizeBytes,
    0,
  );
  const workerType = workerTypeFor(dataBytes);
  if (!workerType) return { ok: false as const, reason: "too_large" as const };
  const loaded = await loadDeps(deps);
  const offsite = requireOffsite(loaded.offsite);
  const bootstrapToken = generateToken("otr");
  const projectId = await workerProjectFor(db, database);
  const [row] = await db
    .insert(DatabaseTestRestore)
    .values({
      databaseId: database.id,
      status: "scheduled",
      backupId: backup.id,
      workerProjectId: projectId,
      bootstrapTokenHash: hashToken(bootstrapToken),
      bootstrapExpiresAt: new Date(now.getTime() + BOOTSTRAP_TOKEN_TTL_MS),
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
        ...restoreSourceOf(offsite, backup, now),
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
      server: { memoryGb: 4, cores: 2 },
      volumeId: null,
      privateNetworkCidr: null,
      publicAccess: false,
      allowedCidrs: [],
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
      counts: null,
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
      counts: null,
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
      backupAt: DatabaseBackup.createdAt,
      checkedTables: DatabaseTestRestore.checkedTables,
      checkedRows: DatabaseTestRestore.checkedRows,
      error: DatabaseTestRestore.error,
      scheduledAt: DatabaseTestRestore.scheduledAt,
      startedAt: DatabaseTestRestore.startedAt,
      finishedAt: DatabaseTestRestore.finishedAt,
    })
    .from(DatabaseTestRestore)
    .innerJoin(
      DatabaseBackup,
      eq(DatabaseBackup.id, DatabaseTestRestore.backupId),
    )
    .where(eq(DatabaseTestRestore.databaseId, databaseId))
    .orderBy(desc(DatabaseTestRestore.scheduledAt))
    .limit(limit);
}
