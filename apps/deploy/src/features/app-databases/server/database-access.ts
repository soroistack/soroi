import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, ne } from "drizzle-orm";
import {
  accessEnvKeyProblem,
  accessRoleProblem,
  databaseNameFor,
} from "~/features/app-databases/app-databases";
import {
  AppDatabase,
  AppDatabaseAccess,
} from "~/features/app-databases/server/schema";
import {
  ownDatabaseOf,
  refuse,
} from "~/features/app-databases/server/shared-postgres";

// An app's role in another app's database (share_app_database). The role owns nothing there:
// the owning app's migrations or its database owner grant what it may read.

const LIVE_STATUSES = ["creating", "ready", "failed", "deleting"] as const;

export async function accessesOfApp(db: DbOrTx, appId: string) {
  return db
    .select()
    .from(AppDatabaseAccess)
    .where(
      and(
        eq(AppDatabaseAccess.appId, appId),
        inArray(AppDatabaseAccess.status, [...LIVE_STATUSES]),
      ),
    );
}

export async function accessesOfDatabase(db: DbOrTx, databaseId: string) {
  return db
    .select()
    .from(AppDatabaseAccess)
    .where(
      and(
        eq(AppDatabaseAccess.databaseId, databaseId),
        inArray(AppDatabaseAccess.status, [...LIVE_STATUSES]),
      ),
    );
}

export async function accessesOfInstances(db: DbOrTx, instanceIds: string[]) {
  if (instanceIds.length === 0) return [];
  return db
    .select()
    .from(AppDatabaseAccess)
    .where(
      and(
        inArray(AppDatabaseAccess.instanceId, instanceIds),
        inArray(AppDatabaseAccess.status, [...LIVE_STATUSES]),
      ),
    );
}

// What ties an app to its server's Postgres besides its own database: its access to other apps'
// databases, and other apps' access to its own.
export async function databaseSharingOf(db: DbOrTx, appId: string) {
  const own = await ownDatabaseOf(db, appId);
  return {
    uses: await accessesOfApp(db, appId),
    usedBy: own ? await accessesOfDatabase(db, own.id) : [],
  };
}

// Postgres role names are global per instance: databases, their roles and access roles.
async function takenNames(db: DbOrTx, instanceId: string) {
  const own = await db
    .select({ name: AppDatabase.name, role: AppDatabase.role })
    .from(AppDatabase)
    .where(
      and(
        eq(AppDatabase.instanceId, instanceId),
        ne(AppDatabase.status, "deleted"),
      ),
    );
  const access = await db
    .select({ role: AppDatabaseAccess.role })
    .from(AppDatabaseAccess)
    .where(
      and(
        eq(AppDatabaseAccess.instanceId, instanceId),
        ne(AppDatabaseAccess.status, "deleted"),
      ),
    );
  return new Set([
    ...own.flatMap((row) => [row.name, row.role]),
    ...access.map((row) => row.role),
  ]);
}

interface AppRef {
  id: string;
  name: string;
  slug: string;
  appServerId: string;
}

// Everything share_app_database checks. Plan and execute both run it, so execute decides on
// the state of its own time.
export async function checkShare(
  db: DbOrTx,
  input: {
    app: AppRef;
    from: AppRef;
    role: string | undefined;
    envKey: string;
  },
) {
  const { app, from } = input;
  if (app.id === from.id) {
    throw refuse(`App "${app.name}" uses its own database already.`);
  }
  if (app.appServerId !== from.appServerId) {
    throw refuse(
      `Apps "${app.name}" and "${from.name}" run on different servers. A shared database is reachable only from its own server.`,
    );
  }
  const database = await ownDatabaseOf(db, from.id);
  if (!database) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `App "${from.name}" has no shared database.`,
    });
  }
  if (database.status !== "ready") {
    throw refuse(`The database of app "${from.name}" is not ready.`);
  }
  const current = await accessesOfApp(db, app.id);
  const same = current.find((row) => row.databaseId === database.id);
  if (same) {
    throw refuse(
      `App "${app.name}" has access to the database of "${from.name}" already, as role "${same.role}". Remove it with unshare_app_database to change it.`,
    );
  }
  const envProblem =
    accessEnvKeyProblem(
      input.envKey,
      (await ownDatabaseOf(db, app.id)) !== null,
    ) ??
    (current.some((row) => row.envKey === input.envKey)
      ? `App "${app.name}" uses ${input.envKey} for another database already.`
      : null);
  if (envProblem) throw refuse(envProblem);
  const taken = await takenNames(db, database.instanceId);
  if (!input.role) {
    return {
      database,
      role: databaseNameFor(`${app.slug}_${database.name}`, taken),
    };
  }
  const roleProblem =
    accessRoleProblem(input.role) ??
    (taken.has(input.role)
      ? `Role "${input.role}" belongs to another database or app in this Postgres.`
      : null);
  if (roleProblem) throw refuse(roleProblem);
  return { database, role: input.role };
}

// The access of an app to another app's database. Missing: NOT_FOUND.
export async function requireAccess(
  db: DbOrTx,
  app: { id: string; name: string },
  from: { id: string; name: string },
) {
  const database = await ownDatabaseOf(db, from.id);
  const access = database
    ? (await accessesOfApp(db, app.id)).find(
        (row) => row.databaseId === database.id,
      )
    : undefined;
  if (!database || !access) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `App "${app.name}" has no access to the database of "${from.name}".`,
    });
  }
  return { database, access };
}
