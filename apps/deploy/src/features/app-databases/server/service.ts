import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gt, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod/v4";
import {
  DATABASE_ENV_KEYS,
  OPEN_RESTORE_STATUSES,
  postgresHeadroom,
  databaseAppSettings,
  tunnelSnippets,
} from "~/features/app-databases/app-databases";
import {
  POSTGRES_CONTAINER,
  RESTORE_MEMORY_MB,
  SHARED_POSTGRES_PORT,
  STANZA,
} from "~/features/app-databases/engine/shared-postgres";
import {
  accessesOfApp,
  accessesOfInstances,
  databaseSharingOf,
} from "~/features/app-databases/server/database-access";
export {
  accessesOfInstances,
  databaseSharingOf,
} from "~/features/app-databases/server/database-access";
import { dueBackups } from "~/features/app-databases/server/host-results";
import {
  AppDatabase,
  AppDatabaseReveal,
  AppPostgres,
  AppPostgresRestore,
} from "~/features/app-databases/server/schema";
import {
  appServerMemory,
  getAppServerProfile,
  getOwnedApp,
  listApps,
  queueHostCommand,
} from "~/features/apps/server/service";
import { recordEvent } from "~/features/audit/server/service";
import {
  getResource,
  listResources,
} from "~/features/cloud-resources/server/service";
import { recoverableWindow } from "~/features/databases/engines/postgres/pgbackrest";

export {
  applyPostgresResult,
  recordPostgresMetrics,
} from "~/features/app-databases/server/host-results";
export {
  attachSharedDatabase,
  loadDatabaseDeps,
  ownDatabaseOf,
  planSharedDatabase,
} from "~/features/app-databases/server/shared-postgres";
export type {
  AppDatabaseDeps,
  LoadedDatabaseDeps,
} from "~/features/app-databases/server/shared-postgres";
export {
  databaseNamesOf,
  instanceEmptyWithout,
  movableDatabaseOf,
  planDatabaseMove,
  prepareDatabaseOnTarget,
  queueMovedDatabaseDrop,
  revertAppDatabase,
  switchAppDatabase,
  targetDatabaseState,
} from "~/features/app-databases/server/database-move";
export {
  appDatabaseOperations,
  createAppDatabaseOperations,
} from "~/features/app-databases/server/operations";
export {
  listPostgresForPatching,
  queuePostgresPatch,
} from "~/features/app-databases/server/postgres-patches";

type InstanceRow = typeof AppPostgres.$inferSelect;

function notFound() {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "Shared Postgres not found.",
  });
}

function windowOf(instance: InstanceRow) {
  return recoverableWindow(
    {
      stanza: STANZA,
      status: { code: 0, message: "ok" },
      cipher: null,
      pgVersion: null,
      backups: instance.backups,
      walMin: null,
      walMax: null,
    },
    instance.lastArchivedAt?.toISOString() ?? null,
  );
}

function lastBackupAt(instance: InstanceRow) {
  const last = instance.backups.filter((backup) => !backup.error).at(-1);
  return last ? new Date(last.stoppedAt) : null;
}

function shortVersion(instance: InstanceRow) {
  return instance.serverVersion?.split(" ")[0] ?? instance.version;
}

// Memory the server's shared Postgres may use, for the server's app headroom. Null without one.
export async function postgresMemoryOf(db: DbOrTx, appServerId: string) {
  const [row] = await db
    .select({ memoryMb: AppPostgres.memoryMb, status: AppPostgres.status })
    .from(AppPostgres)
    .where(eq(AppPostgres.appServerId, appServerId));
  return row ? row.memoryMb : null;
}

export async function findSharedPostgresId(db: DbOrTx, appServerId: string) {
  const [row] = await db
    .select({ id: AppPostgres.id })
    .from(AppPostgres)
    .where(eq(AppPostgres.appServerId, appServerId));
  return row?.id ?? null;
}

// Each shared Postgres with its database names, keyed by server, for the Home server cards.
// It reads no live numbers, because the map stream calls it every few seconds.
export async function listSharedPostgresByServer(
  db: DbOrTx,
  workspaceId: string,
) {
  const [instances, databases] = await Promise.all([
    db
      .select({
        id: AppPostgres.id,
        serverId: AppPostgres.serverResourceId,
        status: AppPostgres.status,
      })
      .from(AppPostgres)
      .where(eq(AppPostgres.workspaceId, workspaceId)),
    db
      .select({
        instanceId: AppDatabase.instanceId,
        appId: AppDatabase.appId,
        name: AppDatabase.name,
      })
      .from(AppDatabase)
      .where(
        and(
          eq(AppDatabase.workspaceId, workspaceId),
          ne(AppDatabase.status, "deleted"),
        ),
      )
      .orderBy(AppDatabase.name),
  ]);
  return instances.flatMap((instance) =>
    instance.serverId
      ? [
          {
            id: instance.id,
            serverId: instance.serverId,
            status: instance.status,
            databases: databases
              .filter((row) => row.instanceId === instance.id)
              .map((row) => ({ name: row.name, appId: row.appId })),
          },
        ]
      : [],
  );
}

// Every shared Postgres of the workspace, for the Databases page.
export async function listSharedPostgres(db: DbOrTx, workspaceId: string) {
  const instances = await db
    .select()
    .from(AppPostgres)
    .where(eq(AppPostgres.workspaceId, workspaceId));
  if (instances.length === 0) return [];
  const [servers, apps, databases] = await Promise.all([
    listResources(db, workspaceId, "server"),
    listApps(db, workspaceId),
    db
      .select({
        instanceId: AppDatabase.instanceId,
        appId: AppDatabase.appId,
        kind: AppDatabase.kind,
        name: AppDatabase.name,
        sizeBytes: AppDatabase.sizeBytes,
      })
      .from(AppDatabase)
      .where(
        and(
          eq(AppDatabase.workspaceId, workspaceId),
          ne(AppDatabase.status, "deleted"),
        ),
      ),
  ]);
  const rows = [];
  for (const instance of instances) {
    const server = servers.find((row) => row.id === instance.serverResourceId);
    const profile = await getAppServerProfile(
      db,
      workspaceId,
      instance.appServerId,
    );
    const live = profile?.latestMetrics?.postgres ?? null;
    const own = databases.filter(
      (row) => row.instanceId === instance.id && row.kind === "app",
    );
    const usedBy = own.flatMap((row) => {
      const app = apps.find((entry) => entry.id === row.appId);
      return app ? [{ id: app.id, name: app.name }] : [];
    });
    const sizeBytes = live
      ? live.databases.reduce((sum, row) => sum + row.sizeBytes, 0)
      : databases
          .filter((row) => row.instanceId === instance.id)
          .reduce((sum, row) => sum + (row.sizeBytes ?? 0), 0);
    rows.push({
      id: instance.id,
      serverId: instance.serverResourceId,
      serverName: server?.name ?? "deleted server",
      location: server?.data.location ?? null,
      status: instance.status,
      statusMessage: instance.statusMessage,
      up: live?.up ?? null,
      version: shortVersion(instance),
      memoryMb: instance.memoryMb,
      usedBy,
      databaseCount: databases.filter((row) => row.instanceId === instance.id)
        .length,
      sizeBytes,
      backupsOn: instance.backupAccountId !== null,
      lastBackupAt: lastBackupAt(instance),
    });
  }
  return rows.sort((a, b) => a.serverName.localeCompare(b.serverName));
}

export type SharedPostgresRow = Awaited<
  ReturnType<typeof listSharedPostgres>
>[number];

async function ownedInstance(
  db: DbOrTx,
  workspaceId: string,
  instanceId: string,
) {
  if (!z.uuid().safeParse(instanceId).success) throw notFound();
  const [instance] = await db
    .select()
    .from(AppPostgres)
    .where(
      and(
        eq(AppPostgres.id, instanceId),
        eq(AppPostgres.workspaceId, workspaceId),
      ),
    );
  if (!instance) throw notFound();
  return instance;
}

// One shared Postgres: its databases, live numbers, backups and the restored copy.
export async function getSharedPostgres(
  db: DbOrTx,
  workspaceId: string,
  instanceId: string,
) {
  const instance = await ownedInstance(db, workspaceId, instanceId);
  const server = instance.serverResourceId
    ? await getResource(db, workspaceId, "server", instance.serverResourceId)
    : null;
  const profile = await getAppServerProfile(
    db,
    workspaceId,
    instance.appServerId,
  );
  const live = profile?.latestMetrics?.postgres ?? null;
  const [databases, apps, restores] = await Promise.all([
    db
      .select()
      .from(AppDatabase)
      .where(
        and(
          eq(AppDatabase.instanceId, instance.id),
          ne(AppDatabase.status, "deleted"),
        ),
      ),
    listApps(db, workspaceId, { serverId: instance.serverResourceId ?? "" }),
    db
      .select()
      .from(AppPostgresRestore)
      .where(eq(AppPostgresRestore.instanceId, instance.id))
      .orderBy(desc(AppPostgresRestore.createdAt))
      .limit(1),
  ]);
  const memory = await appServerMemory(db, instance.appServerId);
  const serverMb = server
    ? Math.round(server.data.serverType.memoryGb * 1024)
    : 0;
  const restore = restores[0] ?? null;
  const restoreOpen =
    restore !== null &&
    (OPEN_RESTORE_STATUSES as readonly string[]).includes(restore.status);
  return {
    id: instance.id,
    label: `Postgres on ${server?.name ?? "a deleted server"}`,
    server: server
      ? { id: server.id, name: server.name, ipv4: server.data.ipv4 }
      : null,
    status: instance.status,
    statusMessage: instance.statusMessage,
    version: shortVersion(instance),
    memoryMb: instance.memoryMb,
    backupsOn: instance.backupAccountId !== null,
    backupRetentionDays: instance.backupRetentionDays,
    live: live
      ? {
          up: live.up,
          connections: live.connections,
          maxConnections: live.maxConnections,
          memoryBytes: live.memoryBytes,
          memoryLimitBytes: live.memoryLimitBytes,
          lastArchivedAt: live.lastArchivedAt,
          lastFailedArchiveAt: live.lastFailedArchiveAt,
          restoreRunning: live.restoreRunning,
        }
      : null,
    databases: databases
      .map((row) => {
        const app = apps.find((entry) => entry.id === row.appId);
        const measured = live?.databases.find(
          (entry) => entry.name === row.name,
        );
        return {
          id: row.id,
          name: row.name,
          role: row.role,
          kind: row.kind,
          status: row.status,
          statusMessage: row.statusMessage,
          copiedFrom: row.copiedFrom,
          app: app ? { id: app.id, name: app.name } : null,
          sizeBytes: measured?.sizeBytes ?? row.sizeBytes,
          connections: measured?.connections ?? null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
    backups: instance.backups.map((backup) => ({
      label: backup.label,
      type: backup.type,
      startedAt: backup.startedAt,
      stoppedAt: backup.stoppedAt,
      error: backup.error,
      sizeBytes: backup.sizeBytes,
    })),
    recoverableWindow: windowOf(instance),
    restore: restore
      ? {
          id: restore.id,
          status: restore.status,
          open: restoreOpen,
          targetType: restore.targetType,
          targetTime: restore.targetTime,
          backupLabel: restore.backupLabel,
          restoredBackup: restore.restoredBackup,
          databases: restore.databases,
          error: restore.error,
          createdAt: restore.createdAt,
          readyAt: restore.readyAt,
        }
      : null,
    headroom: server
      ? postgresHeadroom({
          serverMemoryMb: serverMb,
          apps: memory,
          postgresMb: instance.memoryMb,
          restoreMb: restoreOpen ? RESTORE_MEMORY_MB : 0,
        })
      : null,
  };
}

export type SharedPostgresDetail = Awaited<
  ReturnType<typeof getSharedPostgres>
>;

// The Database section of an app page. Never holds a password.
export async function getAppDatabase(
  db: DbOrTx,
  input: { workspaceId: string; appId: string; userId: string; now?: Date },
) {
  const app = await getOwnedApp(db, input.workspaceId, input.appId);
  const now = input.now ?? new Date();
  const instance = app.appServerId
    ? await db
        .select()
        .from(AppPostgres)
        .where(eq(AppPostgres.appServerId, app.appServerId))
        .then((rows) => rows[0] ?? null)
    : null;
  const rows = await db
    .select()
    .from(AppDatabase)
    .where(
      and(eq(AppDatabase.appId, app.id), ne(AppDatabase.status, "deleted")),
    );
  const own = rows.find((row) => row.kind === "app") ?? null;
  const server = app.serverResourceId
    ? await getResource(db, input.workspaceId, "server", app.serverResourceId)
    : null;
  const profile = app.appServerId
    ? await getAppServerProfile(db, input.workspaceId, app.appServerId)
    : null;
  const live = profile?.latestMetrics?.postgres ?? null;
  const reveals = own
    ? await db
        .select({
          id: AppDatabaseReveal.id,
          createdAt: AppDatabaseReveal.createdAt,
          expiresAt: AppDatabaseReveal.expiresAt,
        })
        .from(AppDatabaseReveal)
        .where(
          and(
            eq(AppDatabaseReveal.appDatabaseId, own.id),
            eq(AppDatabaseReveal.userId, input.userId),
            isNull(AppDatabaseReveal.consumedAt),
            gt(AppDatabaseReveal.expiresAt, now),
          ),
        )
        .orderBy(desc(AppDatabaseReveal.createdAt))
    : [];
  const sizeOf = (name: string, stored: number | null) =>
    live?.databases.find((entry) => entry.name === name)?.sizeBytes ?? stored;
  return {
    appId: app.id,
    appName: app.name,
    serverName: server?.name ?? null,
    instance: instance
      ? {
          id: instance.id,
          status: instance.status,
          statusMessage: instance.statusMessage,
          version: shortVersion(instance),
          memoryMb: instance.memoryMb,
          backupsOn: instance.backupAccountId !== null,
          lastBackupAt: lastBackupAt(instance),
        }
      : null,
    database: own
      ? {
          id: own.id,
          name: own.name,
          role: own.role,
          status: own.status,
          statusMessage: own.statusMessage,
          sizeBytes: sizeOf(own.name, own.sizeBytes),
          connections:
            live?.databases.find((entry) => entry.name === own.name)
              ?.connections ?? null,
          host: POSTGRES_CONTAINER,
          port: SHARED_POSTGRES_PORT,
          envKeys: [...DATABASE_ENV_KEYS],
          tunnel: tunnelSnippets({
            serverIp: server?.data.ipv4 ?? null,
            database: own.name,
            role: own.role,
          }),
          databaseApp: databaseAppSettings({
            serverIp: server?.data.ipv4 ?? null,
            database: own.name,
            role: own.role,
          }),
        }
      : null,
    copies: rows
      .filter((row) => row.kind === "copy")
      .map((row) => ({
        id: row.id,
        name: row.name,
        status: row.status,
        copiedFrom: row.copiedFrom,
        sizeBytes: sizeOf(row.name, row.sizeBytes),
        createdAt: row.createdAt,
      })),
    pendingReveals: reveals,
    sharing: await sharingOfApp(db, input.workspaceId, app.id),
  };
}

// The other apps' databases the app uses, and the apps that use its own (share_app_database).
async function sharingOfApp(db: DbOrTx, workspaceId: string, appId: string) {
  const { uses, usedBy } = await databaseSharingOf(db, appId);
  if (uses.length === 0 && usedBy.length === 0) return { uses: [], usedBy: [] };
  const appNames = new Map(
    (await listApps(db, workspaceId)).map((app) => [app.id, app.name]),
  );
  const databases =
    uses.length > 0
      ? await db
          .select({
            id: AppDatabase.id,
            name: AppDatabase.name,
            appId: AppDatabase.appId,
          })
          .from(AppDatabase)
          .where(
            inArray(
              AppDatabase.id,
              uses.map((row) => row.databaseId),
            ),
          )
      : [];
  const view = (row: (typeof uses)[number]) => ({
    id: row.id,
    role: row.role,
    envKey: row.envKey,
    allowCreate: row.allowCreate,
    status: row.status,
    statusMessage: row.statusMessage,
  });
  return {
    uses: uses.flatMap((row) => {
      const database = databases.find((entry) => entry.id === row.databaseId);
      if (!database?.appId) return [];
      return [
        {
          ...view(row),
          database: database.name,
          fromAppId: database.appId,
          fromAppName: appNames.get(database.appId) ?? database.name,
        },
      ];
    }),
    usedBy: usedBy.flatMap((row) =>
      row.appId
        ? [
            {
              ...view(row),
              appId: row.appId,
              appName: appNames.get(row.appId) ?? row.role,
            },
          ]
        : [],
    ),
  };
}

export type AppDatabaseView = Awaited<ReturnType<typeof getAppDatabase>>;

// Shows a new password once to the person it was made for, then deletes it.
export async function revealAppDatabasePassword(
  db: DbOrTx,
  input: { workspaceId: string; userId: string; revealId: string; now?: Date },
  box?: SecretBox,
) {
  if (!z.uuid().safeParse(input.revealId).success) return null;
  const now = input.now ?? new Date();
  const row = await db.transaction(async (tx) => {
    const [found] = await tx
      .select({
        id: AppDatabaseReveal.id,
        appDatabaseId: AppDatabaseReveal.appDatabaseId,
        encryptedPassword: AppDatabaseReveal.encryptedPassword,
      })
      .from(AppDatabaseReveal)
      .where(
        and(
          eq(AppDatabaseReveal.id, input.revealId),
          eq(AppDatabaseReveal.workspaceId, input.workspaceId),
          eq(AppDatabaseReveal.userId, input.userId),
          isNull(AppDatabaseReveal.consumedAt),
          gt(AppDatabaseReveal.expiresAt, now),
        ),
      )
      .for("update");
    if (!found?.encryptedPassword) return null;
    await tx
      .update(AppDatabaseReveal)
      .set({ consumedAt: now, encryptedPassword: null })
      .where(eq(AppDatabaseReveal.id, found.id));
    return { ...found, encryptedPassword: found.encryptedPassword };
  });
  if (!row) return null;
  const [database] = await db
    .select()
    .from(AppDatabase)
    .where(
      and(
        eq(AppDatabase.id, row.appDatabaseId),
        eq(AppDatabase.workspaceId, input.workspaceId),
      ),
    );
  if (!database?.appId) return null;
  const { defaultSecretBox } =
    await import("~/features/databases/server/agent-commands");
  const password = (box ?? (await defaultSecretBox())).decrypt(
    row.encryptedPassword,
  );
  await recordEvent(db, {
    workspaceId: input.workspaceId,
    actor: { type: "user", id: input.userId, label: null },
    type: "database.credentials_revealed",
    subject: { type: "app", id: database.appId, label: database.name },
    details: { role: database.role, shared: true },
  });
  const tunnel = tunnelSnippets({
    serverIp: null,
    database: database.name,
    role: database.role,
  });
  return {
    database: database.name,
    role: database.role,
    password,
    localUrl: tunnel.url.replace("PASSWORD", encodeURIComponent(password)),
  };
}

// MCP list_app_databases: shared instances, their databases and backups. No secrets.
export async function listAppDatabasesForTool(db: DbOrTx, workspaceId: string) {
  const instances = await listSharedPostgres(db, workspaceId);
  const accesses = await accessesOfInstances(
    db,
    instances.map((instance) => instance.id),
  );
  const appNames = new Map(
    accesses.length > 0
      ? (await listApps(db, workspaceId)).map((app) => [app.id, app.name])
      : [],
  );
  const result = [];
  for (const instance of instances) {
    const detail = await getSharedPostgres(db, workspaceId, instance.id);
    const names = new Map(detail.databases.map((row) => [row.id, row.name]));
    result.push({
      id: instance.id,
      server: instance.serverName,
      status: instance.status,
      version: instance.version,
      memoryMb: instance.memoryMb,
      host: POSTGRES_CONTAINER,
      port: SHARED_POSTGRES_PORT,
      databases: detail.databases.map((row) => ({
        name: row.name,
        role: row.role,
        kind: row.kind,
        status: row.status,
        app: row.app?.name ?? null,
        appId: row.app?.id ?? null,
        sizeBytes: row.sizeBytes,
      })),
      // Apps with a role in another app's database (share_app_database).
      accesses: accesses
        .filter((row) => row.instanceId === instance.id)
        .map((row) => ({
          database: names.get(row.databaseId) ?? null,
          role: row.role,
          app: row.appId ? (appNames.get(row.appId) ?? null) : null,
          appId: row.appId,
          envKey: row.envKey,
          allowCreate: row.allowCreate,
          status: row.status,
          statusMessage: row.statusMessage,
        })),
      backups: detail.backups.slice(-20),
      recoverableWindow: detail.recoverableWindow,
      restore: detail.restore
        ? {
            status: detail.restore.status,
            databases: detail.restore.databases.map((row) => row.name),
          }
        : null,
    });
  }
  return result;
}

// Queues the scheduled backups that are due.
export async function queueDueBackups(db: DbOrTx, now: Date, box?: SecretBox) {
  const due = await dueBackups(db, now);
  if (due.length === 0) return 0;
  const { defaultSecretBox } =
    await import("~/features/databases/server/agent-commands");
  const secretBox = box ?? (await defaultSecretBox());
  for (const instance of due) {
    await queueHostCommand(
      db,
      {
        appServerId: instance.appServerId,
        command: {
          type: "backupPostgres",
          instanceId: instance.id,
          backupType: instance.type,
        },
      },
      secretBox,
    );
    await db
      .update(AppPostgres)
      .set({ backupQueuedAt: now })
      .where(eq(AppPostgres.id, instance.id));
  }
  return due.length;
}

// Ready shared Postgres instances with their ready app databases: what the nightly locked copies cover.
export async function listCopyTargets(db: DbOrTx) {
  const rows = await db
    .select({
      instanceId: AppPostgres.id,
      workspaceId: AppPostgres.workspaceId,
      appServerId: AppPostgres.appServerId,
      database: AppDatabase.name,
    })
    .from(AppPostgres)
    .innerJoin(AppDatabase, eq(AppDatabase.instanceId, AppPostgres.id))
    .where(
      and(
        eq(AppPostgres.status, "ready"),
        eq(AppDatabase.kind, "app"),
        eq(AppDatabase.status, "ready"),
      ),
    );
  const byInstance = new Map<
    string,
    {
      instanceId: string;
      workspaceId: string;
      appServerId: string;
      databases: string[];
    }
  >();
  for (const row of rows) {
    const entry = byInstance.get(row.instanceId) ?? {
      instanceId: row.instanceId,
      workspaceId: row.workspaceId,
      appServerId: row.appServerId,
      databases: [],
    };
    entry.databases.push(row.database);
    byInstance.set(row.instanceId, entry);
  }
  return [...byInstance.values()];
}

// Sends the server presigned upload URLs for tonight's locked copies. URLs and passphrase are sealed.
export async function queueDumpUploads(
  db: DbOrTx,
  input: {
    appServerId: string;
    instanceId: string;
    dumps: { database: string; url: string }[];
    passphrase: string;
  },
  box?: SecretBox,
) {
  const { defaultSecretBox } =
    await import("~/features/databases/server/agent-commands");
  await queueHostCommand(
    db,
    {
      appServerId: input.appServerId,
      command: {
        type: "uploadPostgresDumps",
        instanceId: input.instanceId,
        dumps: input.dumps,
        passphrase: input.passphrase,
      },
    },
    box ?? (await defaultSecretBox()),
  );
}

// The app's databases that still exist, and its access to other apps' databases. app.delete refuses
// them, and a deploy lets the app reach Postgres.
export async function hasSharedDatabase(db: DbOrTx, appId: string) {
  if ((await accessesOfApp(db, appId)).length > 0) return true;
  const [row] = await db
    .select({ id: AppDatabase.id })
    .from(AppDatabase)
    .where(
      and(
        eq(AppDatabase.appId, appId),
        inArray(AppDatabase.status, [
          "creating",
          "ready",
          "failed",
          "deleting",
        ]),
      ),
    )
    .limit(1);
  return row !== undefined;
}
