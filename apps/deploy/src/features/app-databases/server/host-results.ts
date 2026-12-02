import type { PostgresRestoreStatus } from "~/features/app-databases/app-databases";
import type { PostgresMetrics } from "~/features/apps/host-protocol";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNotNull, lt, or, isNull } from "drizzle-orm";
import {
  canMoveRestore,
  nextScheduledBackup,
  POSTGRES_RESTORE_STATUSES,
} from "~/features/app-databases/app-databases";
import { STANZA } from "~/features/app-databases/engine/shared-postgres";
import {
  AppDatabase,
  AppDatabaseAccess,
  AppPostgres,
  AppPostgresRestore,
} from "~/features/app-databases/server/schema";
import { parsePgbackrestInfo } from "~/features/databases/engines/postgres/pgbackrest";

const MAX_MESSAGE = 1000;

function text(value: unknown) {
  return typeof value === "string" ? value : null;
}

function message(error: string | null, fallback: string) {
  return (error ?? fallback).slice(0, MAX_MESSAGE);
}

function sourcesOf(to: PostgresRestoreStatus) {
  return POSTGRES_RESTORE_STATUSES.filter((from) => canMoveRestore(from, to));
}

async function moveRestore(
  db: DbOrTx,
  input: { restoreId: string; appServerId: string },
  to: PostgresRestoreStatus,
  patch: Partial<typeof AppPostgresRestore.$inferInsert> = {},
) {
  const [instance] = await db
    .select({ id: AppPostgres.id })
    .from(AppPostgresRestore)
    .innerJoin(AppPostgres, eq(AppPostgres.id, AppPostgresRestore.instanceId))
    .where(
      and(
        eq(AppPostgresRestore.id, input.restoreId),
        eq(AppPostgres.appServerId, input.appServerId),
      ),
    );
  if (!instance) return;
  await db
    .update(AppPostgresRestore)
    .set({ ...patch, status: to })
    .where(
      and(
        eq(AppPostgresRestore.id, input.restoreId),
        inArray(AppPostgresRestore.status, sourcesOf(to)),
      ),
    );
}

// Only rows of this server's instance. The IDs came from Dokkr, but the check costs nothing.
async function updateDatabase(
  db: DbOrTx,
  input: { databaseId: string; appServerId: string },
  patch: Partial<typeof AppDatabase.$inferInsert>,
) {
  const [row] = await db
    .select({ id: AppDatabase.id })
    .from(AppDatabase)
    .innerJoin(AppPostgres, eq(AppPostgres.id, AppDatabase.instanceId))
    .where(
      and(
        eq(AppDatabase.id, input.databaseId),
        eq(AppPostgres.appServerId, input.appServerId),
      ),
    );
  if (!row) return;
  await db.update(AppDatabase).set(patch).where(eq(AppDatabase.id, row.id));
}

// Host results update only accesses of the reporting server's Postgres.
async function updateAccess(
  db: DbOrTx,
  input: { accessId: string; appServerId: string },
  patch: Partial<typeof AppDatabaseAccess.$inferInsert>,
) {
  const [row] = await db
    .select({ id: AppDatabaseAccess.id })
    .from(AppDatabaseAccess)
    .innerJoin(AppPostgres, eq(AppPostgres.id, AppDatabaseAccess.instanceId))
    .where(
      and(
        eq(AppDatabaseAccess.id, input.accessId),
        eq(AppPostgres.appServerId, input.appServerId),
      ),
    );
  if (!row) return;
  await db
    .update(AppDatabaseAccess)
    .set(patch)
    .where(eq(AppDatabaseAccess.id, row.id));
}

// Follow-ups once a shared Postgres command finished. Returns false for other commands.
export async function applyPostgresResult(
  db: DbOrTx,
  input: {
    appServerId: string;
    command: { type: string; payload: Record<string, unknown> };
    ok: boolean;
    error: string | null;
    output: { kind: string } & Record<string, unknown>;
    now: Date;
  },
) {
  const { payload } = input.command;
  const appServerId = input.appServerId;
  switch (input.command.type) {
    case "ensurePostgres": {
      const instanceId = text(payload.instanceId);
      if (!instanceId) return true;
      await db
        .update(AppPostgres)
        .set(
          input.ok
            ? {
                status: "ready",
                statusMessage: null,
                serverVersion: text(input.output.version),
              }
            : {
                status: "failed",
                statusMessage: message(input.error, "Postgres did not start."),
              },
        )
        .where(
          and(
            eq(AppPostgres.id, instanceId),
            eq(AppPostgres.appServerId, appServerId),
          ),
        );
      return true;
    }
    case "createAppDatabase":
    case "copyDatabaseFromRestore": {
      const databaseId = text(payload.databaseId);
      if (!databaseId) return true;
      const size = input.output.sizeBytes;
      await updateDatabase(
        db,
        { databaseId, appServerId },
        input.ok
          ? {
              status: "ready",
              statusMessage: null,
              ...(typeof size === "number" ? { sizeBytes: size } : {}),
            }
          : {
              status: "failed",
              statusMessage: message(
                input.error,
                "The database was not created.",
              ),
            },
      );
      return true;
    }
    case "dropAppDatabase": {
      const databaseId = text(payload.databaseId);
      if (!databaseId) return true;
      await updateDatabase(
        db,
        { databaseId, appServerId },
        input.ok
          ? { status: "deleted", deletedAt: input.now, statusMessage: null }
          : {
              status: "failed",
              statusMessage: message(
                input.error,
                "The database was not deleted.",
              ),
            },
      );
      return true;
    }
    case "rotateAppDatabasePassword": {
      const databaseId = text(payload.databaseId);
      if (!databaseId || input.ok) return true;
      await updateDatabase(
        db,
        { databaseId, appServerId },
        {
          statusMessage: message(
            input.error,
            "The password change failed. Rotate it again.",
          ),
        },
      );
      return true;
    }
    case "grantDatabaseAccess": {
      const accessId = text(payload.accessId);
      if (!accessId) return true;
      await updateAccess(
        db,
        { accessId, appServerId },
        input.ok
          ? { status: "ready", statusMessage: null }
          : {
              status: "failed",
              statusMessage: message(input.error, "The role was not created."),
            },
      );
      return true;
    }
    case "revokeDatabaseAccess": {
      const accessId = text(payload.accessId);
      if (!accessId) return true;
      await updateAccess(
        db,
        { accessId, appServerId },
        input.ok
          ? { status: "deleted", deletedAt: input.now, statusMessage: null }
          : {
              status: "failed",
              statusMessage: message(
                input.error,
                "The role was not dropped. End the access again.",
              ),
            },
      );
      return true;
    }
    case "backupPostgres": {
      const instanceId = text(payload.instanceId);
      if (instanceId) {
        await db
          .update(AppPostgres)
          .set({ backupQueuedAt: null })
          .where(
            and(
              eq(AppPostgres.id, instanceId),
              eq(AppPostgres.appServerId, appServerId),
            ),
          );
      }
      return true;
    }
    case "restorePostgresCopy": {
      const restoreId = text(payload.restoreId);
      if (!restoreId) return true;
      const output = input.output;
      await moveRestore(
        db,
        { restoreId, appServerId },
        input.ok ? "ready" : "failed",
        input.ok && output.kind === "postgresRestore"
          ? {
              readyAt: input.now,
              restoredBackup: text(output.restoredBackup),
              databases: Array.isArray(output.databases)
                ? (output.databases as { name: string; sizeBytes: number }[])
                : [],
            }
          : { error: message(input.error, "The restore failed.") },
      );
      return true;
    }
    case "dropPostgresRestore": {
      const restoreId = text(payload.restoreId);
      if (!restoreId) return true;
      await moveRestore(
        db,
        { restoreId, appServerId },
        input.ok ? "dropped" : "failed",
        input.ok
          ? { droppedAt: input.now }
          : { error: message(input.error, "The copy was not removed.") },
      );
      return true;
    }
    case "removePostgres": {
      const instanceId = text(payload.instanceId);
      if (!instanceId) return true;
      const { finishInstanceRemoval } =
        await import("~/features/app-databases/server/instance-removal");
      await finishInstanceRemoval(db, {
        instanceId,
        appServerId,
        ok: input.ok,
        error: input.error,
        now: input.now,
      });
      return true;
    }
    case "uploadPostgresDumps": {
      const instanceId = text(payload.instanceId);
      if (!instanceId) return true;
      const output = input.output;
      const { recordDumpResults } =
        await import("~/features/offsite-backups/server/service");
      await recordDumpResults(db, {
        instanceId,
        ok: input.ok,
        error: input.error,
        dumps:
          output.kind === "postgresDumps" && Array.isArray(output.dumps)
            ? (output.dumps as {
                database: string;
                ok: boolean;
                sizeBytes: number;
                error: string | null;
              }[])
            : [],
        now: input.now,
      });
      return true;
    }
    default:
      return false;
  }
}

// Heartbeats: backups from `pgbackrest info` and the last archived WAL. Database sizes
// refresh with the backup list, every few minutes.
export async function recordPostgresMetrics(
  db: DbOrTx,
  input: { appServerId: string; metrics: PostgresMetrics; now: Date },
) {
  const instance = await db
    .select({ id: AppPostgres.id, status: AppPostgres.status })
    .from(AppPostgres)
    .where(eq(AppPostgres.appServerId, input.appServerId))
    .then((rows) => rows[0] ?? null);
  if (!instance) return;
  const timeline =
    input.metrics.backupInfo === undefined
      ? null
      : parsePgbackrestInfo(input.metrics.backupInfo, STANZA);
  const values = {
    ...(input.metrics.lastArchivedAt
      ? { lastArchivedAt: new Date(input.metrics.lastArchivedAt) }
      : {}),
    ...(timeline
      ? { backups: timeline.backups, backupsSyncedAt: input.now }
      : {}),
  };
  // A new instance reports neither yet. An empty update throws, and the heartbeat would fail.
  if (Object.keys(values).length > 0) {
    await db
      .update(AppPostgres)
      .set(values)
      .where(eq(AppPostgres.id, instance.id));
  }
  if (!timeline) return;
  for (const database of input.metrics.databases) {
    await db
      .update(AppDatabase)
      .set({ sizeBytes: Math.round(database.sizeBytes) })
      .where(
        and(
          eq(AppDatabase.instanceId, instance.id),
          eq(AppDatabase.name, database.name),
          inArray(AppDatabase.status, ["ready", "creating"]),
        ),
      );
  }
}

// A queued backup that never reported is retried after this long.
const BACKUP_QUEUE_TIMEOUT_MS = 6 * 60 * 60 * 1000;

// Ready instances with backup storage whose weekly full or daily diff is due.
export async function dueBackups(db: DbOrTx, now: Date) {
  const rows = await db
    .select({
      id: AppPostgres.id,
      appServerId: AppPostgres.appServerId,
      backups: AppPostgres.backups,
    })
    .from(AppPostgres)
    .where(
      and(
        eq(AppPostgres.status, "ready"),
        isNotNull(AppPostgres.backupAccountId),
        or(
          isNull(AppPostgres.backupQueuedAt),
          lt(
            AppPostgres.backupQueuedAt,
            new Date(now.getTime() - BACKUP_QUEUE_TIMEOUT_MS),
          ),
        ),
      ),
    );
  return rows.flatMap((row) => {
    const type = nextScheduledBackup(row.backups, now);
    return type ? [{ ...row, type }] : [];
  });
}
