import type {
  AppDatabaseRow,
  LoadedDatabaseDeps,
} from "~/features/app-databases/server/shared-postgres";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { Actor } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
import { databaseEnv } from "~/features/app-databases/app-databases";
import {
  instanceRemovalBlocker,
  queueInstanceRemoval,
} from "~/features/app-databases/server/instance-removal";
import {
  AppDatabase,
  AppPostgres,
} from "~/features/app-databases/server/schema";
import {
  createReveal,
  ensureInstance,
  planSharedDatabase,
} from "~/features/app-databases/server/shared-postgres";
import { queueHostCommand, setEnvValues } from "~/features/apps/server/service";
import { generatePassword } from "~/features/databases/engines/postgres/scram";

// The shared database side of moving an app to another server (features/apps app-move).
// The new database has no app until the deploy phase: one app owns one database at a time.

interface MoveTarget {
  workspaceId: string;
  appName: string;
  appSlug: string;
  appMemoryMb: number;
  appServerId: string;
  serverResourceId: string;
}

async function rowById(db: DbOrTx, id: string) {
  const [row] = await db
    .select()
    .from(AppDatabase)
    .where(eq(AppDatabase.id, id));
  return row ?? null;
}

// The app's own database, with what the move checks before it starts.
export async function movableDatabaseOf(db: DbOrTx, appId: string) {
  const rows = await db
    .select()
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
    );
  const own = rows.find((row) => row.kind === "app") ?? null;
  const copies = rows.filter((row) => row.kind === "copy");
  return { own, copies };
}

// Checks that the database fits on the new server and names it there. Starts nothing.
export async function planDatabaseMove(db: DbOrTx, target: MoveTarget) {
  const planned = await planSharedDatabase(db, target.workspaceId, {
    appServerId: target.appServerId,
    serverResourceId: target.serverResourceId,
    appName: target.appName,
    appSlug: target.appSlug,
    appId: null,
    newAppMemoryMb: target.appMemoryMb,
    live: false,
  });
  return {
    name: planned.name,
    instance: planned.instance
      ? {
          id: planned.instance.id,
          version: planned.instance.version,
          status: planned.instance.status,
        }
      : null,
    postgresMb: planned.headroom.postgresMb,
    backups: planned.backups,
  };
}

// The new server's shared Postgres (started when it has none) and an empty database and role
// with a new password. The password is stored encrypted and reaches only the sealed command.
export async function prepareDatabaseOnTarget(
  db: DbOrTx,
  target: MoveTarget & { planId: string },
  loaded: LoadedDatabaseDeps,
) {
  const planned = await planSharedDatabase(db, target.workspaceId, {
    appServerId: target.appServerId,
    serverResourceId: target.serverResourceId,
    appName: target.appName,
    appSlug: target.appSlug,
    appId: null,
    newAppMemoryMb: target.appMemoryMb,
    live: false,
  });
  const { instance, created } = await ensureInstance(
    db,
    {
      workspaceId: target.workspaceId,
      appServerId: target.appServerId,
      serverResourceId: target.serverResourceId,
      planned,
      planId: target.planId,
    },
    loaded,
  );
  const password = generatePassword();
  const [database] = await db
    .insert(AppDatabase)
    .values({
      workspaceId: target.workspaceId,
      instanceId: instance.id,
      appId: null,
      kind: "app",
      name: planned.name,
      role: planned.name,
      encryptedPassword: loaded.box.encrypt(password),
      status: "creating",
    })
    .returning();
  if (!database) throw new Error("Database insert returned no row.");
  const command = await queueHostCommand(
    db,
    {
      appServerId: target.appServerId,
      command: {
        type: "createAppDatabase",
        databaseId: database.id,
        database: database.name,
        role: database.role,
        password,
      },
      planId: target.planId,
    },
    loaded.box,
  );
  return {
    databaseId: database.id,
    instanceId: instance.id,
    createdInstance: created,
    commandId: command.id,
  };
}

// What the move waits for in its first phase.
export async function targetDatabaseState(db: DbOrTx, databaseId: string) {
  const [row] = await db
    .select({ database: AppDatabase, instance: AppPostgres })
    .from(AppDatabase)
    .innerJoin(AppPostgres, eq(AppPostgres.id, AppDatabase.instanceId))
    .where(eq(AppDatabase.id, databaseId));
  if (!row) return { database: null, instance: null };
  return {
    database: {
      status: row.database.status,
      message: row.database.statusMessage,
      name: row.database.name,
      role: row.database.role,
    },
    instance: {
      status: row.instance.status,
      message: row.instance.statusMessage,
    },
  };
}

export async function databaseNamesOf(db: DbOrTx, databaseId: string) {
  const row = await rowById(db, databaseId);
  return row ? { name: row.name, role: row.role } : null;
}

async function handOver(
  db: DbOrTx,
  input: { appId: string; from: AppDatabaseRow; to: AppDatabaseRow },
  box: SecretBox,
) {
  if (!input.to.encryptedPassword) {
    throw new Error(`Database "${input.to.name}" has no password.`);
  }
  const password = box.decrypt(input.to.encryptedPassword);
  // The unique index allows one own database per app, so the old one lets go first.
  await db
    .update(AppDatabase)
    .set({ appId: null })
    .where(eq(AppDatabase.id, input.from.id));
  await db
    .update(AppDatabase)
    .set({ appId: input.appId })
    .where(eq(AppDatabase.id, input.to.id));
  await setEnvValues(
    db,
    input.appId,
    databaseEnv({ database: input.to.name, role: input.to.role, password }),
    box,
  );
  return password;
}

// The deploy phase: the app's env points at the new database. Dokkr shows the new password once.
export async function switchAppDatabase(
  db: DbOrTx,
  input: {
    appId: string;
    sourceDatabaseId: string;
    targetDatabaseId: string;
    actor: Actor;
    now: Date;
  },
  box: SecretBox,
) {
  const from = await rowById(db, input.sourceDatabaseId);
  const to = await rowById(db, input.targetDatabaseId);
  if (!from || !to) throw new Error("A database of the move is gone.");
  if (to.appId === input.appId) return null;
  const password = await handOver(db, { appId: input.appId, from, to }, box);
  return createReveal(
    db,
    { database: to, actor: input.actor, password, now: input.now },
    box,
  );
}

// A rollback: the app's env points at its old database again.
export async function revertAppDatabase(
  db: DbOrTx,
  input: { appId: string; sourceDatabaseId: string; targetDatabaseId: string },
  box: SecretBox,
) {
  const from = await rowById(db, input.targetDatabaseId);
  const to = await rowById(db, input.sourceDatabaseId);
  if (!from || !to) throw new Error("A database of the move is gone.");
  if (to.appId === input.appId) return;
  await handOver(db, { appId: input.appId, from, to }, box);
}

// Drops a database the move no longer needs, with its role. Null when it is already gone.
// With removeEmptyInstance, the shared Postgres goes too once nothing else is left on it.
// Both commands run in the agent's build lane, the drop first.
export async function queueMovedDatabaseDrop(
  db: DbOrTx,
  input: {
    databaseId: string;
    removeEmptyInstance: "always" | "never" | "created";
    createdInstance?: boolean;
    planId: string;
  },
  box: SecretBox,
) {
  const [row] = await db
    .select({ database: AppDatabase, instance: AppPostgres })
    .from(AppDatabase)
    .innerJoin(AppPostgres, eq(AppPostgres.id, AppDatabase.instanceId))
    .where(eq(AppDatabase.id, input.databaseId));
  if (!row || row.database.status === "deleted") return [];
  const { database, instance } = row;
  await db
    .update(AppDatabase)
    .set({
      status: "deleting",
      statusMessage: null,
      encryptedPassword: null,
      appId: null,
    })
    .where(eq(AppDatabase.id, database.id));
  const drop = await queueHostCommand(
    db,
    {
      appServerId: instance.appServerId,
      command: {
        type: "dropAppDatabase",
        databaseId: database.id,
        database: database.name,
        role: database.role,
      },
      planId: input.planId,
    },
    box,
  );
  const remove =
    input.removeEmptyInstance === "always" ||
    (input.removeEmptyInstance === "created" && input.createdInstance === true);
  if (!remove || (await instanceRemovalBlocker(db, instance, [database.id]))) {
    return [drop.id];
  }
  const removal = await queueInstanceRemoval(db, instance, box, input.planId);
  return [drop.id, removal.id];
}

// Whether the source's shared Postgres has nothing left once the app's database goes.
export async function instanceEmptyWithout(db: DbOrTx, databaseId: string) {
  const [row] = await db
    .select({ instance: AppPostgres })
    .from(AppDatabase)
    .innerJoin(AppPostgres, eq(AppPostgres.id, AppDatabase.instanceId))
    .where(eq(AppDatabase.id, databaseId));
  if (!row) return false;
  return (
    (await instanceRemovalBlocker(db, row.instance, [databaseId])) === null
  );
}
