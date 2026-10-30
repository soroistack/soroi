import type { BackupTimeline } from "~/features/databases/engines/postgres/pgbackrest";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, isNull, ne, notInArray } from "drizzle-orm";
import { z } from "zod/v4";
import { recoverableWindow } from "~/features/databases/engines/postgres/pgbackrest";
import {
  DatabaseBackup,
  ManagedDatabase,
} from "~/features/databases/server/schema";

export type DatabaseRow = typeof ManagedDatabase.$inferSelect;

export const DATABASE_NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Database not found." });

// By Orbit ID within the workspace. Another workspace's database is NOT_FOUND.
export async function findDatabase(
  db: DbOrTx,
  workspaceId: string,
  id: string,
  options: { allowDeleted?: boolean } = {},
) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select()
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.id, id),
        eq(ManagedDatabase.workspaceId, workspaceId),
        options.allowDeleted
          ? undefined
          : ne(ManagedDatabase.status, "deleted"),
      ),
    );
  return row ?? null;
}

export async function requireDatabase(
  db: DbOrTx,
  workspaceId: string,
  id: string,
  options: { allowDeleted?: boolean } = {},
) {
  const row = await findDatabase(db, workspaceId, id, options);
  if (!row) throw DATABASE_NOT_FOUND();
  return row;
}

// Mirrors pgBackRest's list into database_backup. Backups it no longer lists expired by retention.
export async function syncBackups(
  db: DbOrTx,
  databaseId: string,
  timeline: BackupTimeline,
  now: Date,
) {
  for (const backup of timeline.backups) {
    const values = {
      type: backup.type,
      startedAt: new Date(backup.startedAt),
      stoppedAt: new Date(backup.stoppedAt),
      sizeBytes: backup.sizeBytes,
      repoSizeBytes: backup.repoDeltaBytes ?? backup.repoSizeBytes,
      walStart: backup.walStart,
      walStop: backup.walStop,
      error: backup.error,
      expiredAt: null,
      syncedAt: now,
    };
    await db
      .insert(DatabaseBackup)
      .values({ databaseId, label: backup.label, ...values })
      .onConflictDoUpdate({
        target: [DatabaseBackup.databaseId, DatabaseBackup.label],
        set: values,
      });
  }
  const labels = timeline.backups.map((backup) => backup.label);
  await db
    .update(DatabaseBackup)
    .set({ expiredAt: now })
    .where(
      and(
        eq(DatabaseBackup.databaseId, databaseId),
        isNull(DatabaseBackup.expiredAt),
        labels.length > 0
          ? notInArray(DatabaseBackup.label, labels)
          : undefined,
      ),
    );
}

// The backups Orbit knows and the span a point-in-time restore can reach.
export async function backupTimeline(db: DbOrTx, database: DatabaseRow) {
  const rows = await db
    .select()
    .from(DatabaseBackup)
    .where(
      and(
        eq(DatabaseBackup.databaseId, database.id),
        isNull(DatabaseBackup.expiredAt),
      ),
    )
    .orderBy(asc(DatabaseBackup.stoppedAt));
  const backups = rows.map((row) => ({
    label: row.label,
    type: row.type,
    startedAt: row.startedAt.toISOString(),
    stoppedAt: row.stoppedAt.toISOString(),
    sizeBytes: row.sizeBytes,
    deltaBytes: null,
    repoSizeBytes: row.repoSizeBytes,
    repoDeltaBytes: row.repoSizeBytes,
    walStart: row.walStart,
    walStop: row.walStop,
    prior: null,
    error: row.error,
  }));
  const lastArchivedAt = database.latestMetrics?.backup.lastArchivedAt ?? null;
  const window = recoverableWindow(
    {
      stanza: "",
      status: { code: 0, message: "" },
      cipher: null,
      pgVersion: null,
      backups,
      walMin: null,
      walMax: null,
    },
    // A deleted database archives nothing more. Its window ends with what it archived.
    lastArchivedAt,
  );
  return { backups, window };
}

export async function listDatabases(db: DbOrTx, workspaceId: string) {
  return db
    .select()
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.workspaceId, workspaceId),
        ne(ManagedDatabase.status, "deleted"),
      ),
    )
    .orderBy(asc(ManagedDatabase.createdAt));
}

export async function listDatabasesByIds(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(ManagedDatabase)
    .where(inArray(ManagedDatabase.id, ids));
}
