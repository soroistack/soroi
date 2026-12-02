import type { z } from "zod/v4";
import type {
  AppDatabaseDeps,
  InstanceRow,
} from "~/features/app-databases/server/shared-postgres";
import type { AppDeps } from "~/features/apps/server/service";
import type { OperationContext } from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  addDatabaseInput,
  copyFromRestoreInput,
  DATABASE_ENV_KEYS,
  databaseEnv,
  formatMb,
  instanceIdInput,
  OPEN_RESTORE_STATUSES,
  postgresHeadroom,
  removeDatabaseInput,
  restoredCopyName,
  restoreCopyInput,
  rotateDatabasePasswordInput,
  SHARED_BACKUP_RETENTION_DAYS,
  sharedBackupNowInput,
  databaseAccessUrl,
  shareDatabaseInput,
  unshareDatabaseInput,
} from "~/features/app-databases/app-databases";
import {
  RESTORE_MEMORY_MB,
  SHARED_REPO_PATH,
} from "~/features/app-databases/engine/shared-postgres";
import {
  accessesOfDatabase,
  checkShare,
  requireAccess,
} from "~/features/app-databases/server/database-access";
import {
  instanceRemovalBlocker,
  queueInstanceRemoval,
} from "~/features/app-databases/server/instance-removal";
import {
  AppDatabase,
  AppDatabaseAccess,
  AppPostgres,
  AppPostgresRestore,
} from "~/features/app-databases/server/schema";
import {
  attachSharedDatabase,
  createReveal,
  databasesOfApp,
  liveDatabases,
  loadDatabaseDeps,
  ownDatabaseOf,
  planSharedDatabase,
  queueEnsure,
  refuse,
  userOf,
} from "~/features/app-databases/server/shared-postgres";
import {
  appServerMemory,
  assertAppNotMoving,
  getOwnedApp,
  loadAppDeps,
  queueEnvRestart,
  queueHostCommand,
  setEnvValues,
  unsetEnvKeys,
} from "~/features/apps/server/service";
import {
  ensureBackupAccount,
  hasBackupCapacity,
  rotateBackupAccount,
} from "~/features/backup-boxes/server/service";
import {
  defaultCloudDeps,
  getResource,
} from "~/features/cloud-resources/server/service";
import { generatePassword } from "~/features/databases/engines/postgres/scram";
import { OFFSITE_RETENTION_DAYS } from "~/features/offsite-backups/offsite-backups";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";

function appSubject(app: { id: string; name: string }) {
  return { type: "app" as const, id: app.id, label: app.name };
}

function serverSubject(instance: InstanceRow, label: string) {
  return {
    type: "server" as const,
    id: instance.serverResourceId,
    label,
  };
}

async function requireAppWithServer(ctx: OperationContext, appId: string) {
  const app = await getOwnedApp(ctx.db, ctx.workspace.id, appId);
  await assertAppNotMoving(ctx.db, app);
  if (!app.appServerId || !app.serverResourceId) {
    throw refuse(`App "${app.name}" has no server.`);
  }
  return {
    app,
    appServerId: app.appServerId,
    serverResourceId: app.serverResourceId,
  };
}

async function requireOwnDatabase(
  db: DbOrTx,
  app: { id: string; name: string },
) {
  const database = await ownDatabaseOf(db, app.id);
  if (!database) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `App "${app.name}" has no shared database.`,
    });
  }
  return database;
}

// A shared Postgres of the workspace with its server's name. Another workspace's is NOT_FOUND.
async function requireInstance(
  db: DbOrTx,
  workspaceId: string,
  instanceId: string,
) {
  const [instance] = await db
    .select()
    .from(AppPostgres)
    .where(
      and(
        eq(AppPostgres.id, instanceId),
        eq(AppPostgres.workspaceId, workspaceId),
      ),
    );
  if (!instance) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Shared Postgres not found.",
    });
  }
  const server = instance.serverResourceId
    ? await getResource(db, workspaceId, "server", instance.serverResourceId)
    : null;
  if (!server) throw refuse("The server of this Postgres is gone.");
  return { instance, server, label: `Postgres on ${server.name}` };
}

function requireReady(instance: InstanceRow) {
  if (instance.status !== "ready") {
    throw refuse(
      instance.status === "failed"
        ? `The shared Postgres failed: ${instance.statusMessage ?? "unknown error"}`
        : instance.status === "removing"
          ? "The shared Postgres is being removed."
          : "The shared Postgres is still starting. Try again in a few minutes.",
    );
  }
}

function requireBackups(instance: InstanceRow) {
  if (!instance.backupAccountId) {
    throw refuse(
      "This server has no backup storage, so there is nothing to restore from.",
    );
  }
}

async function openRestore(db: DbOrTx, instanceId: string) {
  const [row] = await db
    .select()
    .from(AppPostgresRestore)
    .where(
      and(
        eq(AppPostgresRestore.instanceId, instanceId),
        inArray(AppPostgresRestore.status, [...OPEN_RESTORE_STATUSES]),
      ),
    )
    .orderBy(desc(AppPostgresRestore.createdAt))
    .limit(1);
  return row ?? null;
}

async function droppableRestore(db: DbOrTx, instanceId: string) {
  const restore = await openRestore(db, instanceId);
  if (!restore || restore.status === "dropping") {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "There is no restored copy to drop.",
    });
  }
  if (restore.status === "restoring") {
    throw refuse("The copy is still restoring. Drop it when it is ready.");
  }
  return restore;
}

function targetLine(input: z.output<typeof restoreCopyInput>) {
  return input.backupLabel
    ? `the backup ${input.backupLabel}`
    : input.targetTime
      ? new Date(input.targetTime).toISOString().replace(".000Z", "Z")
      : "the latest moment";
}

// Tests pass deps with a fake box, clock and Hetzner. The registry uses the default.
export function createAppDatabaseOperations(
  deps: AppDatabaseDeps & AppDeps = defaultCloudDeps,
) {
  const load = async () => ({
    ...(await loadDatabaseDeps(deps)),
    apps: await loadAppDeps(deps),
  });

  const addDatabase = defineOperation({
    name: "app.add_database",
    toolName: "add_app_database",
    description:
      "Gives an app its own Postgres database on its app server, free: Soroi Deploy starts one shared Postgres per server (if none runs yet), creates a database and a role that owns only it, and sets DATABASE_URL, PGHOST, PGPORT, PGDATABASE, PGUSER and PGPASSWORD in the app's env. Copied every night, encrypted, to the locked backup bucket and kept 30 days. Only apps on that server can connect. A live app restarts to get it. Best for small apps; for a large or busy database use create_database (a dedicated server, paid).",
    input: addDatabaseInput,
    plan: async (ctx, input) => {
      const { app, appServerId, serverResourceId } = await requireAppWithServer(
        ctx,
        input.appId,
      );
      const planned = await planSharedDatabase(ctx.db, ctx.workspace.id, {
        appServerId,
        serverResourceId,
        appName: app.name,
        appSlug: app.slug,
        appId: app.id,
        newAppMemoryMb: null,
        live: app.currentDeploymentId !== null,
      });
      return {
        summary: `Add a Postgres database to app "${app.name}"`,
        effects: planned.effects,
        destructive: false,
        paid: false,
        cost: FREE,
        subject: appSubject(app),
      };
    },
    execute: async (ctx, input) => {
      const app = await getOwnedApp(ctx.db, ctx.workspace.id, input.appId);
      await assertAppNotMoving(ctx.db, app);
      return attachSharedDatabase(
        {
          db: ctx.db,
          workspaceId: ctx.workspace.id,
          actor: ctx.actor,
          planId: ctx.planId,
        },
        app,
        await load(),
      );
    },
  });

  async function removal(
    ctx: OperationContext,
    input: z.output<typeof removeDatabaseInput>,
  ) {
    const { app, appServerId } = await requireAppWithServer(ctx, input.appId);
    const all = await databasesOfApp(ctx.db, app.id);
    const own = all.find((row) => row.kind === "app") ?? null;
    if (input.database) {
      const copy = all.find(
        (row) => row.kind === "copy" && row.name === input.database,
      );
      if (!copy) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `App "${app.name}" has no restored copy "${input.database}".${own?.name === input.database ? " Leave out database to remove the app's own database." : ""}`,
        });
      }
      return { app, appServerId, own: null, drop: [copy] };
    }
    if (!own) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: `App "${app.name}" has no shared database.`,
      });
    }
    const shared = await accessesOfDatabase(ctx.db, own.id);
    if (shared.length > 0) {
      throw refuse(
        `Other apps use this database (${shared.map((row) => `role "${row.role}"`).join(", ")}). End their access with unshare_app_database first.`,
      );
    }
    // Copies first: the role goes with the last database it owns.
    return {
      app,
      appServerId,
      own,
      drop: [...all.filter((row) => row.kind === "copy"), own],
    };
  }

  const removeDatabase = defineOperation({
    name: "app.remove_database",
    toolName: "remove_app_database",
    description:
      "Deletes an app's shared Postgres database and its role, and removes DATABASE_URL and the PG* variables from the app's env. All data in it is deleted. Backups keep it until they expire, so a restored copy can bring it back until then. With database set, deletes only that restored copy.",
    input: removeDatabaseInput,
    plan: async (ctx, input) => {
      const found = await removal(ctx, input);
      const retention = SHARED_BACKUP_RETENTION_DAYS;
      return {
        summary: found.own
          ? `Delete the database of app "${found.app.name}"`
          : `Delete restored copy "${input.database}"`,
        effects: [
          ...found.drop.map(
            (row) =>
              `Delete database "${row.name}" and all its data${row.kind === "copy" ? " (a restored copy)" : ""}`,
          ),
          ...(found.own
            ? [
                `Delete role "${found.own.role}"`,
                `Remove ${DATABASE_ENV_KEYS.join(", ")} from app "${found.app.name}". The running app loses its database at once`,
                `Backups keep the data for ${retention} days. Until then you can restore a copy from the Databases page`,
                "The shared Postgres keeps running for the other apps on the server",
              ]
            : ["The app's own database stays"]),
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: appSubject(found.app),
      };
    },
    execute: async (ctx, input) => {
      const found = await removal(ctx, input);
      const loaded = await load();
      for (const row of found.drop) {
        const last = found.own !== null && row.id === found.own.id;
        await ctx.db
          .update(AppDatabase)
          .set({ status: "deleting", statusMessage: null })
          .where(eq(AppDatabase.id, row.id));
        await queueHostCommand(
          ctx.db,
          {
            appServerId: found.appServerId,
            command: {
              type: "dropAppDatabase",
              databaseId: row.id,
              database: row.name,
              role: last ? row.role : null,
            },
            planId: ctx.planId,
          },
          loaded.box,
        );
      }
      if (found.own) {
        await ctx.db
          .update(AppDatabase)
          .set({ encryptedPassword: null })
          .where(eq(AppDatabase.id, found.own.id));
        await unsetEnvKeys(ctx.db, found.app.id, [...DATABASE_ENV_KEYS]);
      }
      return {
        appId: found.app.id,
        deleted: found.drop.map((row) => row.name),
      };
    },
  });

  const rotatePassword = defineOperation({
    name: "app.rotate_database_password",
    toolName: "rotate_app_database_password",
    description:
      "Gives an app's shared Postgres role a new password, updates DATABASE_URL and PGPASSWORD, and restarts the app with its current version so it uses the new one. Soroi Deploy shows the new password once on the app page. Free.",
    input: rotateDatabasePasswordInput,
    plan: async (ctx, input) => {
      const { app } = await requireAppWithServer(ctx, input.appId);
      const database = await requireOwnDatabase(ctx.db, app);
      if (database.status !== "ready") {
        throw refuse(`The database of app "${app.name}" is not ready yet.`);
      }
      return {
        summary: `Rotate the database password of app "${app.name}"`,
        effects: [
          `Set a new password for role "${database.role}"`,
          `Update DATABASE_URL and PGPASSWORD of app "${app.name}"`,
          app.currentDeploymentId
            ? `Restart app "${app.name}" with its current version. New connections with the old password fail until it runs again`
            : "The app's first deploy gets the new password",
          "Soroi Deploy shows the new password once on the app page",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: appSubject(app),
      };
    },
    execute: async (ctx, input) => {
      const { app, appServerId } = await requireAppWithServer(ctx, input.appId);
      const database = await requireOwnDatabase(ctx.db, app);
      const loaded = await load();
      const password = generatePassword();
      await ctx.db
        .update(AppDatabase)
        .set({ encryptedPassword: loaded.box.encrypt(password) })
        .where(eq(AppDatabase.id, database.id));
      // The password changes before the restart is queued, and both share the agent's build lane.
      await queueHostCommand(
        ctx.db,
        {
          appServerId,
          command: {
            type: "rotateAppDatabasePassword",
            databaseId: database.id,
            role: database.role,
            password,
          },
          planId: ctx.planId,
        },
        loaded.box,
      );
      await setEnvValues(
        ctx.db,
        app.id,
        databaseEnv({ database: database.name, role: database.role, password }),
        loaded.box,
      );
      const revealId = await createReveal(
        ctx.db,
        { database, actor: ctx.actor, password, now: loaded.now() },
        loaded.box,
      );
      const restart = await queueEnvRestart(
        ctx.db,
        { appId: app.id, userId: userOf(ctx.actor), planId: ctx.planId },
        { box: loaded.box, now: loaded.now() },
      );
      return {
        appId: app.id,
        databaseId: database.id,
        revealId,
        restartDeploymentId: restart?.deployment?.id ?? null,
      };
    },
  });

  const backupNow = defineOperation({
    name: "postgres.backup_now",
    toolName: "backup_shared_postgres",
    description:
      "Starts a backup of a server's shared Postgres now: full (default) or diff (changes since the last full). Soroi Deploy also backs up by itself: weekly full, daily diff, WAL continuously. Free.",
    input: sharedBackupNowInput,
    plan: async ({ db, workspace }, input) => {
      const { instance, label } = await requireInstance(
        db,
        workspace.id,
        input.instanceId,
      );
      requireReady(instance);
      requireBackups(instance);
      return {
        summary: `Back up ${label} now`,
        effects: [
          input.type === "full"
            ? "Take a full backup of every database on it"
            : "Back up what changed since the last full backup",
          "The apps keep running while it runs",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: serverSubject(instance, label),
      };
    },
    execute: async ({ db, workspace, planId }, input) => {
      const { instance } = await requireInstance(
        db,
        workspace.id,
        input.instanceId,
      );
      requireReady(instance);
      requireBackups(instance);
      const loaded = await load();
      await queueHostCommand(
        db,
        {
          appServerId: instance.appServerId,
          command: {
            type: "backupPostgres",
            instanceId: instance.id,
            backupType: input.type,
          },
          planId,
        },
        loaded.box,
      );
      await db
        .update(AppPostgres)
        .set({ backupQueuedAt: loaded.now() })
        .where(eq(AppPostgres.id, instance.id));
      return { instanceId: instance.id, type: input.type };
    },
  });

  async function restoreContext(
    ctx: OperationContext,
    input: z.output<typeof restoreCopyInput>,
  ) {
    const found = await requireInstance(
      ctx.db,
      ctx.workspace.id,
      input.instanceId,
    );
    requireReady(found.instance);
    requireBackups(found.instance);
    if (found.instance.backups.length === 0) {
      throw refuse(
        "There is no backup yet. The first one runs right after Postgres starts.",
      );
    }
    if (
      input.backupLabel &&
      !found.instance.backups.some(
        (backup) => backup.label === input.backupLabel,
      )
    ) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: `There is no backup ${input.backupLabel}.`,
      });
    }
    const open = await openRestore(ctx.db, found.instance.id);
    if (open) {
      throw refuse(
        open.status === "ready"
          ? "A restored copy already exists. Drop it first (drop_shared_postgres_restore)."
          : "A restored copy is on its way. Wait for it, then drop it before you restore another.",
      );
    }
    const serverMb = Math.round(found.server.data.serverType.memoryGb * 1024);
    const headroom = postgresHeadroom({
      serverMemoryMb: serverMb,
      apps: await appServerMemory(ctx.db, found.instance.appServerId),
      postgresMb: found.instance.memoryMb,
      restoreMb: RESTORE_MEMORY_MB,
    });
    if (!headroom.fits) {
      throw refuse(
        `Server "${found.server.name}" has no ${formatMb(RESTORE_MEMORY_MB)} of memory to spare for a restored copy. Stop an app or resize the server first.`,
      );
    }
    return found;
  }

  const restoreCopy = defineOperation({
    name: "postgres.restore_copy",
    toolName: "restore_shared_postgres_copy",
    description:
      "Restores a server's shared Postgres backups, as of a point in time or a backup label, into a temporary side copy on the same server. The live databases and apps are not touched. Then copy one app's database out of it with copy_database_from_restore, and drop the side copy with drop_shared_postgres_restore. Free.",
    input: restoreCopyInput,
    plan: async (ctx, input) => {
      const found = await restoreContext(ctx, input);
      return {
        summary: `Restore a copy of ${found.label} as of ${targetLine(input)}`,
        effects: [
          `Restore every database on it as of ${targetLine(input)} into a temporary side copy on server "${found.server.name}", with at most ${formatMb(RESTORE_MEMORY_MB)} of memory`,
          "The live databases and the apps keep running and are not changed",
          "Next, copy one app's database out of the copy. Then drop the copy",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: serverSubject(found.instance, found.label),
      };
    },
    execute: async (ctx, input) => {
      const found = await restoreContext(ctx, input);
      const loaded = await load();
      // A failed copy may still hold the side container. The new restore removes it first.
      await ctx.db
        .update(AppPostgresRestore)
        .set({ status: "dropped", droppedAt: loaded.now() })
        .where(
          and(
            eq(AppPostgresRestore.instanceId, found.instance.id),
            eq(AppPostgresRestore.status, "failed"),
          ),
        );
      const target = input.backupLabel
        ? { type: "backup" as const, label: input.backupLabel }
        : input.targetTime
          ? { type: "time" as const, time: input.targetTime }
          : { type: "latest" as const };
      const [restore] = await ctx.db
        .insert(AppPostgresRestore)
        .values({
          workspaceId: ctx.workspace.id,
          instanceId: found.instance.id,
          status: "restoring",
          targetType: target.type,
          targetTime: input.targetTime ? new Date(input.targetTime) : null,
          backupLabel: input.backupLabel ?? null,
        })
        .returning();
      if (!restore) throw new Error("Restore insert returned no row.");
      await queueHostCommand(
        ctx.db,
        {
          appServerId: found.instance.appServerId,
          command: {
            type: "restorePostgresCopy",
            restoreId: restore.id,
            version: found.instance.version as "16" | "17",
            memoryMb: RESTORE_MEMORY_MB,
            target,
          },
          planId: ctx.planId,
        },
        loaded.box,
      );
      return { instanceId: found.instance.id, restoreId: restore.id };
    },
  });

  async function copyContext(
    ctx: OperationContext,
    input: z.output<typeof copyFromRestoreInput>,
  ) {
    const found = await requireInstance(
      ctx.db,
      ctx.workspace.id,
      input.instanceId,
    );
    requireReady(found.instance);
    const restore = await openRestore(ctx.db, found.instance.id);
    if (restore?.status !== "ready") {
      throw refuse(
        "Restore a copy first (restore_shared_postgres_copy) and wait until it is ready.",
      );
    }
    if (!restore.databases.some((row) => row.name === input.database)) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: `The restored copy has no database "${input.database}".`,
      });
    }
    const live = await liveDatabases(ctx.db, found.instance.id);
    const source = live.find(
      (row) => row.kind === "app" && row.name === input.database,
    );
    if (!source?.appId) {
      throw refuse(
        `Database "${input.database}" no longer belongs to an app on this server, so the copy would have no owner. Add a database to an app first.`,
      );
    }
    const app = await getOwnedApp(ctx.db, ctx.workspace.id, source.appId);
    const taken = new Set(live.map((row) => row.name));
    const name =
      input.name ??
      restoredCopyName(
        input.database,
        restore.targetTime ?? restore.createdAt,
        taken,
      );
    if (taken.has(name)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `Database "${name}" already exists. Pick another name.`,
      });
    }
    return { ...found, restore, source, app, name };
  }

  const copyFromRestore = defineOperation({
    name: "postgres.copy_database_from_restore",
    toolName: "copy_database_from_restore",
    description:
      "Copies one database out of a server's restored copy into a NEW database on the live shared Postgres, e.g. shop_restored_20261030, owned by the same app role. The app's live database is not touched: point DATABASE_URL at the copy, or copy rows back yourself. Free.",
    input: copyFromRestoreInput,
    plan: async (ctx, input) => {
      const found = await copyContext(ctx, input);
      return {
        summary: `Copy "${input.database}" from the restored copy into "${found.name}"`,
        effects: [
          `Create database "${found.name}" on ${found.label} with the data of "${input.database}" from the restored copy`,
          `Role "${found.source.role}" of app "${found.app.name}" owns it, so the app can use it`,
          `The live database "${input.database}" is not changed`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: appSubject(found.app),
      };
    },
    execute: async (ctx, input) => {
      const loaded = await load();
      const found = await copyContext(ctx, input);
      const [copy] = await ctx.db
        .insert(AppDatabase)
        .values({
          workspaceId: ctx.workspace.id,
          instanceId: found.instance.id,
          appId: found.app.id,
          kind: "copy",
          name: found.name,
          role: found.source.role,
          status: "creating",
          restoreId: found.restore.id,
          copiedFrom: input.database,
        })
        .returning();
      if (!copy) throw new Error("Copy insert returned no row.");
      await queueHostCommand(
        ctx.db,
        {
          appServerId: found.instance.appServerId,
          command: {
            type: "copyDatabaseFromRestore",
            databaseId: copy.id,
            restoreId: found.restore.id,
            source: input.database,
            database: found.name,
            owner: found.source.role,
          },
          planId: ctx.planId,
        },
        loaded.box,
      );
      return { databaseId: copy.id, database: found.name, appId: found.app.id };
    },
  });

  const dropRestore = defineOperation({
    name: "postgres.drop_restore",
    toolName: "drop_shared_postgres_restore",
    description:
      "Removes a server's temporary restored copy and frees its memory and disk. Databases already copied out of it stay. Free.",
    input: instanceIdInput,
    plan: async ({ db, workspace }, input) => {
      const { instance, label } = await requireInstance(
        db,
        workspace.id,
        input.instanceId,
      );
      await droppableRestore(db, instance.id);
      return {
        summary: `Drop the restored copy of ${label}`,
        effects: [
          "Stop and delete the temporary restored copy",
          "Databases you copied out of it stay. The live databases are not touched",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: serverSubject(instance, label),
      };
    },
    execute: async ({ db, workspace, planId }, input) => {
      const { instance } = await requireInstance(
        db,
        workspace.id,
        input.instanceId,
      );
      const restore = await droppableRestore(db, instance.id);
      const loaded = await load();
      await db
        .update(AppPostgresRestore)
        .set({ status: "dropping" })
        .where(eq(AppPostgresRestore.id, restore.id));
      await queueHostCommand(
        db,
        {
          appServerId: instance.appServerId,
          command: { type: "dropPostgresRestore", restoreId: restore.id },
          planId,
        },
        loaded.box,
      );
      return { instanceId: instance.id, restoreId: restore.id };
    },
  });

  const resetBackupAccess = defineOperation({
    name: "postgres.reset_backup_access",
    toolName: "reset_shared_postgres_backup_access",
    description:
      "Gives a server's shared Postgres new credentials for its backup storage: a new password for its own storage account and a new key on the server. The old ones stop working. A server without backups, or with backups in the old Object Storage, moves to Soroi Deploy's backup storage: a new repository and a fresh full backup. Free.",
    input: instanceIdInput,
    plan: async ({ db, workspace }, input) => {
      const { instance, label } = await requireInstance(
        db,
        workspace.id,
        input.instanceId,
      );
      requireReady(instance);
      const effects = instance.backupAccountId
        ? [
            "Give this server's backup storage account a new password. The old password stops working at once",
            "The server makes a new key and replaces its old key on the backup storage",
            "Backups and point-in-time restore continue in the same repository",
          ]
        : (await hasBackupCapacity(db))
          ? [
              "Create a backup storage account for this server in Soroi Deploy's backup storage. Only this server can reach it",
              "Point pgBackRest at it, create a new repository there and take a fresh full backup at once",
              "WAL archiving continues into the new repository",
              "Backups this server made before in Object Storage are no longer used: restores reach only backups from now on",
            ]
          : null;
      if (!effects) {
        throw refuse(
          "Soroi Deploy has no backup storage free right now. Try again later.",
        );
      }
      return {
        summary: instance.backupAccountId
          ? `Reset the backup access of ${label}`
          : `Move the backups of ${label} to Soroi Deploy's backup storage`,
        effects: [...effects, "The apps keep running"],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: serverSubject(instance, label),
      };
    },
    execute: async ({ db, workspace, planId }, input) => {
      const { instance, server } = await requireInstance(
        db,
        workspace.id,
        input.instanceId,
      );
      requireReady(instance);
      const loaded = await load();
      let updated = instance;
      if (instance.backupAccountId) {
        await rotateBackupAccount(db, instance.backupAccountId, loaded.backups);
      } else {
        const account = await ensureBackupAccount(
          db,
          {
            appServerId: instance.appServerId,
            workspaceId: workspace.id,
            location: server.data.location,
          },
          loaded.backups,
        );
        if (!account) {
          throw refuse(
            "Soroi Deploy has no backup storage free right now. Try again later.",
          );
        }
        // The old repository's backups cannot be restored from the new one.
        const [moved] = await db
          .update(AppPostgres)
          .set({
            backupAccountId: account.id,
            backupRepoPath: SHARED_REPO_PATH,
            backups: [],
            backupsSyncedAt: null,
            backupQueuedAt: null,
            lastArchivedAt: null,
          })
          .where(eq(AppPostgres.id, instance.id))
          .returning();
        if (!moved) throw new Error("The shared Postgres disappeared.");
        updated = moved;
      }
      await queueEnsure(db, updated, loaded, planId);
      return { instanceId: instance.id, moved: !instance.backupAccountId };
    },
  });

  const removeInstance = defineOperation({
    name: "postgres.remove_instance",
    toolName: "remove_shared_postgres",
    description:
      "Removes a server's shared Postgres once no database is left on it: stops its container and deletes its data directory, which frees its memory for apps. Refuses while any database or restored copy is still there. Its backups stay for their retention, then Soroi Deploy deletes them; the nightly locked copies stay until they expire. A database added later starts a new shared Postgres. Free.",
    input: instanceIdInput,
    plan: async ({ db, workspace }, input) => {
      const { instance, server, label } = await requireInstance(
        db,
        workspace.id,
        input.instanceId,
      );
      const blocker = await instanceRemovalBlocker(db, instance);
      if (blocker)
        throw refuse(`Soroi Deploy cannot remove ${label}: ${blocker}`);
      return {
        summary: `Remove ${label}`,
        effects: [
          `Stop the shared Postgres on server "${server.name}" and delete its data directory. It has no databases`,
          `Frees its ${formatMb(instance.memoryMb)} of memory for the apps on "${server.name}"`,
          ...(instance.backupAccountId
            ? [
                `Its backups stay ${instance.backupRetentionDays} days, then Soroi Deploy deletes them`,
              ]
            : []),
          `Nightly locked copies of databases it held stay until they expire (${OFFSITE_RETENTION_DAYS} days)`,
          "A database you add later on this server starts a new shared Postgres",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: serverSubject(instance, label),
      };
    },
    execute: async ({ db, workspace, planId }, input) => {
      const { instance, label } = await requireInstance(
        db,
        workspace.id,
        input.instanceId,
      );
      const blocker = await instanceRemovalBlocker(db, instance);
      if (blocker)
        throw refuse(`Soroi Deploy cannot remove ${label}: ${blocker}`);
      const loaded = await load();
      await queueInstanceRemoval(db, instance, loaded.box, planId);
      return { instanceId: instance.id, appServerId: instance.appServerId };
    },
  });

  async function sharing(
    ctx: OperationContext,
    input: z.output<typeof shareDatabaseInput>,
  ) {
    const target = await requireAppWithServer(ctx, input.appId);
    const source = await requireAppWithServer(ctx, input.fromAppId);
    const checked = await checkShare(ctx.db, {
      app: { ...target.app, appServerId: target.appServerId },
      from: { ...source.app, appServerId: source.appServerId },
      role: input.role,
      envKey: input.envKey,
    });
    return { ...target, from: source.app, ...checked };
  }

  const shareDatabase = defineOperation({
    name: "app.share_database",
    toolName: "share_app_database",
    description:
      "Lets an app use another app's shared Postgres database on the same server, e.g. a second app that reads the first one's users. Soroi Deploy creates a login role for the app with CONNECT on that database (and CREATE with allowCreate, so it can make its own schema), stores its password encrypted and sets the connection URL in the app's env under envKey (default DATABASE_URL). The role owns no tables: the database's own app (its migrations) or its owner grants what the role may read. A role that exists already but that Soroi Deploy does not know (made by hand) gets a new password, so Soroi Deploy manages it from then on. A live app restarts to get the env and to reach Postgres. Free.",
    input: shareDatabaseInput,
    plan: async (ctx, input) => {
      const found = await sharing(ctx, input);
      const rights = input.allowCreate ? "CONNECT and CREATE" : "CONNECT";
      return {
        summary: `Let app "${found.app.name}" use the database of app "${found.from.name}"`,
        effects: [
          `Create role "${found.role}" with ${rights} on database "${found.database.name}" of app "${found.from.name}". A role of that name made by hand gets a new password and no superuser, CREATEDB or CREATEROLE rights`,
          `Set ${input.envKey} of app "${found.app.name}" to the connection URL. Soroi Deploy keeps the password encrypted and never shows it`,
          `The role owns no tables. App "${found.from.name}" or the database owner grants what it may read`,
          found.app.currentDeploymentId
            ? `Restart app "${found.app.name}" with its current version, so it gets ${input.envKey} and reaches Postgres`
            : `The first deploy of app "${found.app.name}" gets ${input.envKey}`,
        ],
        destructive: false,
        paid: false,
        sensitive: `App "${found.app.name}" gets access to the database of app "${found.from.name}".`,
        cost: FREE,
        subject: appSubject(found.app),
      };
    },
    execute: async (ctx, input) => {
      const found = await sharing(ctx, input);
      const loaded = await load();
      const password = generatePassword();
      const [access] = await ctx.db
        .insert(AppDatabaseAccess)
        .values({
          workspaceId: ctx.workspace.id,
          instanceId: found.database.instanceId,
          databaseId: found.database.id,
          appId: found.app.id,
          role: found.role,
          envKey: input.envKey,
          allowCreate: input.allowCreate,
          encryptedPassword: loaded.box.encrypt(password),
          status: "creating",
        })
        .returning();
      if (!access) throw new Error("Access insert returned no row.");
      // The role exists before the restart is queued: both run in the agent's build lane.
      await queueHostCommand(
        ctx.db,
        {
          appServerId: found.appServerId,
          command: {
            type: "grantDatabaseAccess",
            accessId: access.id,
            database: found.database.name,
            role: found.role,
            password,
            allowCreate: input.allowCreate,
          },
          planId: ctx.planId,
        },
        loaded.box,
      );
      await setEnvValues(
        ctx.db,
        found.app.id,
        {
          [input.envKey]: databaseAccessUrl({
            database: found.database.name,
            role: found.role,
            password,
          }),
        },
        loaded.box,
      );
      const restart = await queueEnvRestart(
        ctx.db,
        { appId: found.app.id, userId: userOf(ctx.actor), planId: ctx.planId },
        { box: loaded.box, now: loaded.now() },
      );
      return {
        appId: found.app.id,
        accessId: access.id,
        role: found.role,
        envKey: input.envKey,
        restartDeploymentId: restart?.deployment?.id ?? null,
      };
    },
  });

  async function unsharing(
    ctx: OperationContext,
    input: z.output<typeof unshareDatabaseInput>,
  ) {
    const target = await requireAppWithServer(ctx, input.appId);
    const from = await getOwnedApp(ctx.db, ctx.workspace.id, input.fromAppId);
    return {
      ...target,
      from,
      ...(await requireAccess(ctx.db, target.app, from)),
    };
  }

  const unshareDatabase = defineOperation({
    name: "app.unshare_database",
    toolName: "unshare_app_database",
    description:
      "Ends an app's access to another app's shared database (made with share_app_database): drops its role and removes its env var. What the role owns in that database (for example its own schema and tables) goes to the database owner, so no data is deleted. The app loses the connection at once.",
    input: unshareDatabaseInput,
    plan: async (ctx, input) => {
      const found = await unsharing(ctx, input);
      return {
        summary: `End the access of app "${found.app.name}" to the database of app "${found.from.name}"`,
        effects: [
          `Drop role "${found.access.role}". App "${found.app.name}" loses its connection to database "${found.database.name}" at once`,
          `What role "${found.access.role}" owns in database "${found.database.name}" goes to its owner "${found.database.role}". No data is deleted`,
          `Remove ${found.access.envKey} from app "${found.app.name}"`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: appSubject(found.app),
      };
    },
    execute: async (ctx, input) => {
      const found = await unsharing(ctx, input);
      const loaded = await load();
      await ctx.db
        .update(AppDatabaseAccess)
        .set({
          status: "deleting",
          statusMessage: null,
          encryptedPassword: null,
        })
        .where(eq(AppDatabaseAccess.id, found.access.id));
      await queueHostCommand(
        ctx.db,
        {
          appServerId: found.appServerId,
          command: {
            type: "revokeDatabaseAccess",
            accessId: found.access.id,
            database: found.database.name,
            role: found.access.role,
          },
          planId: ctx.planId,
        },
        loaded.box,
      );
      await unsetEnvKeys(ctx.db, found.app.id, [found.access.envKey]);
      return { appId: found.app.id, accessId: found.access.id };
    },
  });

  return {
    addDatabase,
    removeDatabase,
    rotatePassword,
    shareDatabase,
    unshareDatabase,
    backupNow,
    restoreCopy,
    copyFromRestore,
    dropRestore,
    resetBackupAccess,
    removeInstance,
  };
}

export const appDatabaseOperations = createAppDatabaseOperations();
