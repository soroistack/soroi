import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { BackupStorageConfig } from "~/features/databases/server/backup-storage";
import type { DatabaseRow } from "~/features/databases/server/database-records";
import type { DatabaseDeps } from "~/features/databases/server/provisioning";
import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  max,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { recordEvent } from "~/features/audit/server/service";
import {
  defaultCloudDeps,
  getResource,
  listResources,
  withoutManaged,
} from "~/features/cloud-resources/server/service";
import {
  connectionUri,
  DATABASE_SIZE_NAMES,
  DEFAULT_BACKUP_RETENTION_DAYS,
  DATABASE_SIZES,
  POSTGRES_VERSIONS,
} from "~/features/databases/databases";
import { repositoryBytes } from "~/features/databases/engines/postgres/pgbackrest";
import {
  defaultSecretBox,
  listCommands,
} from "~/features/databases/server/agent-commands";
import {
  backupLocations,
  backupStorageFromEnv,
} from "~/features/databases/server/backup-storage";
import { quoteDatabase } from "~/features/databases/server/database-quote";
import {
  backupTimeline,
  DATABASE_NOT_FOUND,
  findDatabase,
  listDatabases,
} from "~/features/databases/server/database-records";
import {
  DatabaseBackup,
  DatabaseCredentialReveal,
  DatabaseRestore,
  DatabaseTestRestore,
  ManagedDatabase,
} from "~/features/databases/server/schema";
import { listTestRestores } from "~/features/databases/server/test-restore";
import { findLocation } from "~/features/locations/locations";
import { DEFAULT_LOCATION } from "~/features/projects/projects";

export {
  databaseOperations,
  createDatabaseOperations,
} from "~/features/databases/server/operations";

export { defaultSecretBox } from "~/features/databases/server/agent-commands";

export {
  backupStorageFromEnv,
  bucketFor,
  repoSettingsFor,
} from "~/features/databases/server/backup-storage";
export type { BackupStorageConfig } from "~/features/databases/server/backup-storage";
export { silentDatabases } from "~/features/databases/server/operator-health";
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

// The monthly selling price of a database as it is now. Null when prices are unavailable.
async function monthlyCentsOf(row: DatabaseRow, deps: DatabaseDeps) {
  try {
    const quote = await quoteDatabase(
      {
        serverType: row.serverType,
        location: row.location,
        volumeGb: row.volumeGb,
        retentionDays: row.backupRetentionDays,
      },
      deps,
    );
    return quote.monthlyCents;
  } catch (error) {
    console.error(`Price of database ${row.id} is unavailable`, error);
    return null;
  }
}

// When each database's newest good backup finished.
async function lastBackupTimes(db: DbOrTx, databaseIds: string[]) {
  if (databaseIds.length === 0) return new Map<string, Date>();
  const rows = await db
    .select({
      databaseId: DatabaseBackup.databaseId,
      stoppedAt: max(DatabaseBackup.stoppedAt),
    })
    .from(DatabaseBackup)
    .where(
      and(
        inArray(DatabaseBackup.databaseId, databaseIds),
        eq(DatabaseBackup.error, false),
        isNull(DatabaseBackup.expiredAt),
      ),
    )
    .groupBy(DatabaseBackup.databaseId);
  return new Map(
    rows.flatMap((row) =>
      row.stoppedAt ? [[row.databaseId, row.stoppedAt] as const] : [],
    ),
  );
}

// The list page: each summary with its last backup and monthly price.
export async function listDatabaseRows(
  db: DbOrTx,
  workspaceId: string,
  deps: DatabaseDeps = defaultCloudDeps,
) {
  const rows = await listDatabases(db, workspaceId);
  const [lastBackups, prices] = await Promise.all([
    lastBackupTimes(
      db,
      rows.map((row) => row.id),
    ),
    Promise.all(rows.map((row) => monthlyCentsOf(row, deps))),
  ]);
  return rows.map((row, index) => ({
    ...toSummary(row),
    lastBackupAt: lastBackups.get(row.id) ?? null,
    monthlyCents: prices[index] ?? null,
  }));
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
  deps: DatabaseDeps = defaultCloudDeps,
) {
  const row = await requireSummaryRow(db, workspaceId, id);
  const target = alias(ManagedDatabase, "restore_target");
  const [commands, restores, lastBackups, monthlyCents, restoredFrom] =
    await Promise.all([
      listCommands(db, row.id, 20),
      db
        .select({
          id: DatabaseRestore.id,
          sourceDatabaseId: DatabaseRestore.sourceDatabaseId,
          targetDatabaseId: DatabaseRestore.targetDatabaseId,
          targetName: target.name,
          targetStatus: target.status,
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
        .innerJoin(target, eq(target.id, DatabaseRestore.targetDatabaseId))
        .where(
          and(
            eq(DatabaseRestore.workspaceId, workspaceId),
            eq(DatabaseRestore.sourceDatabaseId, row.id),
          ),
        )
        .orderBy(desc(DatabaseRestore.createdAt))
        .limit(20),
      lastBackupTimes(db, [row.id]),
      monthlyCentsOf(row, deps),
      row.restoredFromId
        ? findDatabase(db, workspaceId, row.restoredFromId)
        : null,
    ]);
  return {
    ...toSummary(row),
    commands,
    restores,
    lastBackupAt: lastBackups.get(row.id) ?? null,
    monthlyCents,
    restoredFrom: restoredFrom
      ? {
          id: restoredFrom.id,
          name: restoredFrom.name,
          status: restoredFrom.status,
        }
      : null,
  };
}

export async function getDatabaseMetrics(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await requireSummaryRow(db, workspaceId, id);
  return metricsOf(row);
}

function metricsOf(row: DatabaseRow) {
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

// The agent's latest heartbeat plus 5 minutes of server CPU. CPU is best effort.
export async function loadDatabaseLiveMetrics(
  db: DbOrTx,
  workspaceId: string,
  id: string,
  deps: DatabaseDeps = defaultCloudDeps,
) {
  const row = await requireSummaryRow(db, workspaceId, id);
  let cpu: { t: number; v: number }[] = [];
  if (row.serverResourceId) {
    try {
      const server = await getResource(
        db,
        workspaceId,
        "server",
        row.serverResourceId,
        { includeManaged: true },
      );
      if (server) {
        const { loadLiveMetrics } =
          await import("~/features/servers/server/service");
        const points = await loadLiveMetrics(db, server, deps);
        cpu = points.map((point) => ({ t: point.t, v: point.cpu }));
      }
    } catch (error) {
      console.error(`Live CPU of database ${row.id} failed`, error);
    }
  }
  return { status: row.status, metrics: metricsOf(row), cpu };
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
  await recordEvent(db, {
    workspaceId: database.workspaceId,
    actor: { type: "user", id: input.userId, label: null },
    type: "database.credentials_revealed",
    subject: { type: "database", id: database.id, label: database.name },
    details: { role: row.role },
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

// The public price list on the database hosting page. Quoted in one location, the default one when
// it has backup storage. Signed-out visitors see it, so it holds selling prices only.
export async function getDatabasePlanPrices(
  deps: DatabaseDeps = defaultCloudDeps,
  storage?: BackupStorageConfig,
) {
  const { locations } = await getDatabaseOptions(storage);
  const location = locations.includes(DEFAULT_LOCATION)
    ? DEFAULT_LOCATION
    : (locations[0] ?? DEFAULT_LOCATION);
  const sizes = await Promise.all(
    DATABASE_SIZE_NAMES.map(async (name) => {
      const quote = await quoteDatabase(
        {
          serverType: DATABASE_SIZES[name].serverType,
          location,
          volumeGb: DATABASE_SIZES[name].volumeGb,
          retentionDays: DEFAULT_BACKUP_RETENTION_DAYS,
        },
        deps,
      );
      return { name, monthlyCents: quote.monthlyCents };
    }),
  );
  return { location, sizes };
}

// The create form: presets with vCPU, RAM and the monthly price per location, and a default
// location where the workspace already runs servers.
export async function getCreateDatabaseOptions(
  db: DbOrTx,
  workspace: WorkspaceRow,
  deps: DatabaseDeps = defaultCloudDeps,
  storage?: BackupStorageConfig,
) {
  const base = await getDatabaseOptions(storage);
  const { getCreateOptions } =
    await import("~/features/servers/server/service");
  const [serverOptions, servers] = await Promise.all([
    getCreateOptions(db, workspace, deps),
    listResources(db, workspace.id, "server"),
  ]);
  const sizes = await Promise.all(
    DATABASE_SIZE_NAMES.map(async (name) => {
      const size = DATABASE_SIZES[name];
      const type = serverOptions.serverTypes.find(
        (entry) => entry.name === size.serverType,
      );
      const prices = await Promise.all(
        base.locations
          .filter((location) => type?.availableIn.includes(location))
          .map(async (location) => {
            const quote = await quoteDatabase(
              {
                serverType: size.serverType,
                location,
                volumeGb: size.volumeGb,
                retentionDays: DEFAULT_BACKUP_RETENTION_DAYS,
              },
              deps,
            );
            return { location, monthlyCents: quote.monthlyCents };
          }),
      );
      return {
        name,
        serverType: size.serverType,
        volumeGb: size.volumeGb,
        cores: type?.cores ?? null,
        memoryGb: type?.memoryGb ?? null,
        prices,
      };
    }),
  );
  const counts = new Map<string, number>();
  for (const server of withoutManaged(servers)) {
    const location = server.data.location;
    if (base.locations.includes(location))
      counts.set(location, (counts.get(location) ?? 0) + 1);
  }
  const busiest = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    versions: base.versions,
    sizes,
    locations: base.locations.map((code) => ({
      code,
      city: findLocation(code)?.city ?? code,
    })),
    defaultLocation: busiest?.[0] ?? null,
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
