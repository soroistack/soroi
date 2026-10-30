import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { BackupStorageConfig } from "~/features/databases/server/backup-storage";
import type { DatabaseRow } from "~/features/databases/server/database-records";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import { z } from "zod/v4";
import {
  connectionUri,
  DATABASE_SIZES,
  POSTGRES_VERSIONS,
} from "~/features/databases/databases";
import { repositoryBytes } from "~/features/databases/engines/postgres/pgbackrest";
import { recordDatabaseEvent } from "~/features/databases/server/agent-api";
import {
  defaultSecretBox,
  listCommands,
} from "~/features/databases/server/agent-commands";
import {
  backupLocations,
  backupStorageFromEnv,
} from "~/features/databases/server/backup-storage";
import {
  backupTimeline,
  DATABASE_NOT_FOUND,
  findDatabase,
  listDatabases,
} from "~/features/databases/server/database-records";
import {
  DatabaseCredentialReveal,
  DatabaseRestore,
  DatabaseTestRestore,
  ManagedDatabase,
} from "~/features/databases/server/schema";
import { listTestRestores } from "~/features/databases/server/test-restore";

export {
  databaseOperations,
  createDatabaseOperations,
} from "~/features/databases/server/operations";
export type { DatabaseDeps } from "~/features/databases/server/provisioning";

// What tenants see of a database. Never includes token hashes or the cipher pass.
export function toSummary(row: DatabaseRow) {
  const metrics = row.latestMetrics;
  return {
    id: row.id,
    name: row.name,
    engine: row.engine,
    version: row.version,
    status: row.status,
    statusMessage: row.statusMessage,
    location: row.location,
    serverType: row.serverType,
    volumeGb: row.volumeGb,
    host: row.host,
    publicHost: row.publicAccess ? row.publicHost : null,
    port: row.port,
    publicAccess: row.publicAccess,
    allowedCidrs: row.allowedCidrs,
    backupRetentionDays: row.backupRetentionDays,
    restoredFromId: row.restoredFromId,
    lastHeartbeatAt: row.lastHeartbeatAt,
    lastTestRestoreAt: row.lastTestRestoreAt,
    deleteAfter: row.deleteAfter,
    postgresVersion: metrics?.postgres.version ?? null,
    diskUsedBytes: metrics?.disk?.usedBytes ?? null,
    diskTotalBytes: metrics?.disk?.totalBytes ?? null,
    createdAt: row.createdAt,
  };
}

export type DatabaseSummary = ReturnType<typeof toSummary>;

export async function listDatabaseSummaries(db: DbOrTx, workspaceId: string) {
  return (await listDatabases(db, workspaceId)).map(toSummary);
}

async function requireSummaryRow(db: DbOrTx, workspaceId: string, id: string) {
  const row = await findDatabase(db, workspaceId, id);
  if (!row) throw DATABASE_NOT_FOUND();
  return row;
}

export async function getDatabaseDetail(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await requireSummaryRow(db, workspaceId, id);
  const [commands, restores] = await Promise.all([
    listCommands(db, row.id, 20),
    db
      .select({
        id: DatabaseRestore.id,
        sourceDatabaseId: DatabaseRestore.sourceDatabaseId,
        targetDatabaseId: DatabaseRestore.targetDatabaseId,
        targetType: DatabaseRestore.targetType,
        targetTime: DatabaseRestore.targetTime,
        backupLabel: DatabaseRestore.backupLabel,
        status: DatabaseRestore.status,
        restoredBackup: DatabaseRestore.restoredBackup,
        error: DatabaseRestore.error,
        createdAt: DatabaseRestore.createdAt,
        finishedAt: DatabaseRestore.finishedAt,
        switchedOverAt: DatabaseRestore.switchedOverAt,
      })
      .from(DatabaseRestore)
      .where(
        and(
          eq(DatabaseRestore.workspaceId, workspaceId),
          eq(DatabaseRestore.sourceDatabaseId, row.id),
        ),
      )
      .orderBy(desc(DatabaseRestore.createdAt))
      .limit(20),
  ]);
  return { ...toSummary(row), commands, restores };
}

export async function getDatabaseMetrics(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await requireSummaryRow(db, workspaceId, id);
  const metrics = row.latestMetrics;
  if (!metrics) return null;
  return {
    collectedAt: metrics.collectedAt,
    postgres: metrics.postgres,
    disk: metrics.disk,
    lastArchivedAt: metrics.backup.lastArchivedAt,
    lastFailedArchiveAt: metrics.backup.lastFailedArchiveAt,
    failedArchiveCount: metrics.backup.failedArchiveCount,
  };
}

// Everything a client needs to connect, except the password. MCP returns this too.
export async function getConnectionInfo(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await requireSummaryRow(db, workspaceId, id);
  const info = {
    host: row.host,
    publicHost: row.publicAccess ? row.publicHost : null,
    port: row.port,
    database: row.defaultDatabase,
    user: row.adminRole,
    sslmode: "require" as const,
  };
  return {
    ...info,
    uri: info.host ? connectionUri({ ...info, host: info.host }) : null,
    publicUri: info.publicHost
      ? connectionUri({ ...info, host: info.publicHost })
      : null,
  };
}

// The backup timeline and the window the point-in-time slider covers.
export async function getBackupTimeline(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await findDatabase(db, workspaceId, id, { allowDeleted: true });
  if (!row) throw DATABASE_NOT_FOUND();
  const timeline = await backupTimeline(db, row);
  return {
    backups: timeline.backups,
    recoverableWindow: timeline.window,
    repositoryBytes: repositoryBytes({
      stanza: "",
      status: { code: 0, message: "" },
      cipher: null,
      pgVersion: null,
      backups: timeline.backups,
      walMin: null,
      walMax: null,
    }),
    lastArchivedAt: row.latestMetrics?.backup.lastArchivedAt ?? null,
    backupsExpireAt: row.backupsExpireAt,
  };
}

export async function getTestRestoreHistory(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await requireSummaryRow(db, workspaceId, id);
  return listTestRestores(db, row.id);
}

// Reveals still waiting for this person, newest first. Holds no password.
export async function listPendingReveals(
  db: DbOrTx,
  input: { workspaceId: string; userId: string; databaseId: string },
) {
  return db
    .select({
      id: DatabaseCredentialReveal.id,
      role: DatabaseCredentialReveal.role,
      database: DatabaseCredentialReveal.database,
      createdAt: DatabaseCredentialReveal.createdAt,
      expiresAt: DatabaseCredentialReveal.expiresAt,
    })
    .from(DatabaseCredentialReveal)
    .where(
      and(
        eq(DatabaseCredentialReveal.workspaceId, input.workspaceId),
        eq(DatabaseCredentialReveal.userId, input.userId),
        eq(DatabaseCredentialReveal.databaseId, input.databaseId),
        isNull(DatabaseCredentialReveal.consumedAt),
        isNotNull(DatabaseCredentialReveal.encryptedPassword),
        gt(DatabaseCredentialReveal.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(DatabaseCredentialReveal.createdAt));
}

// Returns the password once, to the person the plan belonged to. The stored copy is wiped in the same transaction.
export async function revealCredentials(
  db: DbOrTx,
  input: { workspaceId: string; userId: string; revealId: string; now?: Date },
  box?: SecretBox,
) {
  if (!z.uuid().safeParse(input.revealId).success) return null;
  const now = input.now ?? new Date();
  const row = await db.transaction(async (tx) => {
    const [found] = await tx
      .select({
        id: DatabaseCredentialReveal.id,
        databaseId: DatabaseCredentialReveal.databaseId,
        role: DatabaseCredentialReveal.role,
        database: DatabaseCredentialReveal.database,
        encryptedPassword: DatabaseCredentialReveal.encryptedPassword,
      })
      .from(DatabaseCredentialReveal)
      .where(
        and(
          eq(DatabaseCredentialReveal.id, input.revealId),
          eq(DatabaseCredentialReveal.workspaceId, input.workspaceId),
          eq(DatabaseCredentialReveal.userId, input.userId),
          isNull(DatabaseCredentialReveal.consumedAt),
          gt(DatabaseCredentialReveal.expiresAt, now),
        ),
      )
      .for("update");
    if (!found?.encryptedPassword) return null;
    await tx
      .update(DatabaseCredentialReveal)
      .set({ consumedAt: now, encryptedPassword: null })
      .where(eq(DatabaseCredentialReveal.id, found.id));
    return { ...found, encryptedPassword: found.encryptedPassword };
  });
  if (!row) return null;
  const database = await findDatabase(db, input.workspaceId, row.databaseId);
  if (!database) return null;
  const password = (box ?? (await defaultSecretBox())).decrypt(
    row.encryptedPassword,
  );
  await recordDatabaseEvent(db, database, "database.credentials_revealed", {
    role: row.role,
    userId: input.userId,
  });
  const host = database.host ?? database.publicHost ?? "";
  return {
    role: row.role,
    database: row.database,
    password,
    uri: `postgresql://${encodeURIComponent(row.role)}:${encodeURIComponent(password)}@${host}:${database.port}/${encodeURIComponent(row.database)}?sslmode=require`,
  };
}

// What the create form offers. Locations without a backup bucket cannot host databases.
export async function getDatabaseOptions(storage?: BackupStorageConfig) {
  const config = storage ?? (await backupStorageFromEnv());
  return {
    versions: POSTGRES_VERSIONS,
    sizes: Object.entries(DATABASE_SIZES).map(([name, size]) => ({
      name,
      ...size,
    })),
    locations: backupLocations(config),
  };
}

// Failed test restores across all workspaces, for operators.
export async function listFailedTestRestores(db: DbOrTx, since: Date) {
  return db
    .select({
      id: DatabaseTestRestore.id,
      databaseId: DatabaseTestRestore.databaseId,
      databaseName: ManagedDatabase.name,
      workspaceId: ManagedDatabase.workspaceId,
      error: DatabaseTestRestore.error,
      targetTime: DatabaseTestRestore.targetTime,
      finishedAt: DatabaseTestRestore.finishedAt,
    })
    .from(DatabaseTestRestore)
    .innerJoin(
      ManagedDatabase,
      eq(ManagedDatabase.id, DatabaseTestRestore.databaseId),
    )
    .where(
      and(
        eq(DatabaseTestRestore.status, "failed"),
        gt(DatabaseTestRestore.finishedAt, since),
      ),
    )
    .orderBy(desc(DatabaseTestRestore.finishedAt))
    .limit(200);
}

// Wipes passwords nobody revealed in time.
export async function expireReveals(db: DbOrTx, now: Date) {
  await db
    .update(DatabaseCredentialReveal)
    .set({ encryptedPassword: null })
    .where(
      and(
        isNotNull(DatabaseCredentialReveal.encryptedPassword),
        lt(DatabaseCredentialReveal.expiresAt, now),
      ),
    );
}

// The name other features show when they refuse to touch a database's own resources.
export async function managedDatabaseLabel(db: DbOrTx, databaseId: string) {
  if (!z.uuid().safeParse(databaseId).success) return "(unknown)";
  const [row] = await db
    .select({ name: ManagedDatabase.name })
    .from(ManagedDatabase)
    .where(eq(ManagedDatabase.id, databaseId));
  return row ? `"${row.name}"` : "(deleted)";
}
