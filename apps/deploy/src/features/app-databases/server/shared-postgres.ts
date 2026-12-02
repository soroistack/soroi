import type { PostgresBackupRepo } from "~/features/apps/host-protocol";
import type { AppRow, LoadedAppDeps } from "~/features/apps/server/service";
import type { BackupBoxDeps } from "~/features/backup-boxes/server/service";
import type { ProjectProviderFactory } from "~/features/cloud-resources/server/project-providers";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { Actor } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import type { Clock } from "~/providers/hetzner/clock";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, ne } from "drizzle-orm";
import {
  databaseEnv,
  databaseNameFor,
  DATABASE_ENV_KEYS,
  defaultPostgresMemoryMb,
  formatMb,
  postgresHeadroom,
  SHARED_BACKUP_RETENTION_DAYS,
  SHARED_POSTGRES_VERSION,
} from "~/features/app-databases/app-databases";
import {
  POSTGRES_CONTAINER,
  SHARED_POSTGRES_PORT,
  SHARED_REPO_PATH,
} from "~/features/app-databases/engine/shared-postgres";
import {
  AppDatabase,
  AppDatabaseReveal,
  AppPostgres,
} from "~/features/app-databases/server/schema";
import {
  appServerMemory,
  listEnvKeys,
  queueEnvRestart,
  queueHostCommand,
  setEnvValues,
} from "~/features/apps/server/service";
import {
  backupTargetOf,
  ensureBackupAccount,
  findBackupAccount,
  hasBackupCapacity,
  keepBackupAccount,
} from "~/features/backup-boxes/server/service";
import { hetznerProjectProviders } from "~/features/cloud-resources/server/project-providers";
import { getResource } from "~/features/cloud-resources/server/service";
import { generatePassword } from "~/features/databases/engines/postgres/scram";
import { OFFSITE_RETENTION_DAYS } from "~/features/offsite-backups/offsite-backups";

export type InstanceRow = typeof AppPostgres.$inferSelect;
export type AppDatabaseRow = typeof AppDatabase.$inferSelect;

// Tests pass their own box, clock and the fake Hetzner. Production loads them on use.
export interface AppDatabaseDeps {
  secretBox?: () => Promise<SecretBox>;
  now?: () => Date;
  // Reaches Dokkr's backup Storage Boxes.
  providers?: ProjectProviderFactory;
  clock?: Clock;
}

export interface LoadedDatabaseDeps {
  box: SecretBox;
  now: () => Date;
  backups: BackupBoxDeps;
}

export async function loadDatabaseDeps(
  deps: AppDatabaseDeps,
): Promise<LoadedDatabaseDeps> {
  const { defaultSecretBox } =
    await import("~/features/databases/server/agent-commands");
  const box = await (deps.secretBox ?? defaultSecretBox)();
  const now = deps.now ?? (() => new Date());
  return {
    box,
    now,
    backups: {
      providers: deps.providers ?? hetznerProjectProviders,
      box,
      clock: deps.clock,
      now,
    },
  };
}

export const REVEAL_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// e.g. /postgres-20261125T0930, for an instance that starts in an account used before.
export function freshRepoPath(now: Date) {
  const stamp = now.toISOString().slice(0, 16).replaceAll(/[-:]/g, "");
  return `${SHARED_REPO_PATH}-${stamp}`;
}

export function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

export function userOf(actor: Actor) {
  return actor.type === "system" ? null : actor.userId;
}

export async function findInstance(db: DbOrTx, appServerId: string) {
  const [row] = await db
    .select()
    .from(AppPostgres)
    .where(eq(AppPostgres.appServerId, appServerId));
  return row ?? null;
}

export async function liveDatabases(db: DbOrTx, instanceId: string) {
  return db
    .select()
    .from(AppDatabase)
    .where(
      and(
        eq(AppDatabase.instanceId, instanceId),
        ne(AppDatabase.status, "deleted"),
      ),
    );
}

// The app's own database and its copies, while they exist.
export async function databasesOfApp(db: DbOrTx, appId: string) {
  return db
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
}

export async function ownDatabaseOf(db: DbOrTx, appId: string) {
  const rows = await databasesOfApp(db, appId);
  return rows.find((row) => row.kind === "app") ?? null;
}

async function serverOf(db: DbOrTx, workspaceId: string, resourceId: string) {
  const server = await getResource(db, workspaceId, "server", resourceId);
  if (!server) throw refuse("The app's server is gone.");
  return server;
}

// Whether the server has backups or can get them: its own sub-account, or a free slot in a backup box.
async function backupsPossible(
  db: DbOrTx,
  instance: InstanceRow | null,
  appServerId: string,
) {
  if (instance) return instance.backupAccountId !== null;
  return (
    (await findBackupAccount(db, appServerId)) !== null ||
    (await hasBackupCapacity(db))
  );
}

export interface SharedTarget {
  appServerId: string;
  serverResourceId: string;
  appName: string;
  appSlug: string;
  // Null while app.create plans: the app does not exist yet.
  appId: string | null;
  // A new app's memory limit. It counts toward the headroom like the others.
  newAppMemoryMb: number | null;
  // True when the app runs now: it restarts to get the env.
  live: boolean;
}

// Checks that a shared database fits and returns the plan lines. Starts no container.
export async function planSharedDatabase(
  db: DbOrTx,
  workspaceId: string,
  target: SharedTarget,
) {
  const server = await serverOf(db, workspaceId, target.serverResourceId);
  const instance = await findInstance(db, target.appServerId);
  if (instance?.status === "removing") {
    throw refuse(
      `The shared Postgres on server "${server.name}" is being removed. Try again in a few minutes.`,
    );
  }
  if (target.appId && (await ownDatabaseOf(db, target.appId))) {
    throw refuse(`App "${target.appName}" already has a database.`);
  }
  const serverMb = Math.round(server.data.serverType.memoryGb * 1024);
  const apps = await appServerMemory(db, target.appServerId);
  const headroom = postgresHeadroom({
    serverMemoryMb: serverMb,
    apps: [
      ...apps,
      ...(target.newAppMemoryMb === null
        ? []
        : [{ memoryLimitMb: target.newAppMemoryMb, usedMb: null }]),
    ],
    postgresMb: instance?.memoryMb ?? defaultPostgresMemoryMb(serverMb),
  });
  if (!instance && !headroom.fits) {
    throw refuse(
      `Server "${server.name}" has ${formatMb(headroom.totalMb)} of memory. Its apps use ${formatMb(headroom.appsMb)}, the system keeps ${formatMb(headroom.systemMb)}, and Postgres needs ${formatMb(headroom.postgresMb)}. Resize the server, move an app to another server, or pick a dedicated database.`,
    );
  }
  const names = new Set(
    instance
      ? (await liveDatabases(db, instance.id)).map((row) => row.name)
      : [],
  );
  const name = databaseNameFor(target.appSlug, names);
  const envKeys = target.appId
    ? new Set((await listEnvKeys(db, target.appId)).map((row) => row.key))
    : new Set<string>();
  const replaced = DATABASE_ENV_KEYS.filter((key) => envKeys.has(key));
  const backups = await backupsPossible(db, instance, target.appServerId);
  // Every database Dokkr hosts gets a locked copy each night. Without the bucket, nothing gets a database.
  const { offsiteConfigFromEnv } =
    await import("~/features/offsite-backups/server/service");
  if (!(await offsiteConfigFromEnv())) {
    throw refuse(
      "Soroi Deploy has no locked backup bucket yet, so it adds no database. Set the OFFSITE_* values in Soroi Deploy's .env first (docs/mvp.md, section 1.9).",
    );
  }
  const effects = [
    ...(instance
      ? instance.status === "failed"
        ? [
            `Start the shared Postgres on server "${server.name}" again. It failed before: ${instance.statusMessage ?? "unknown error"}`,
          ]
        : [
            `Use the shared Postgres ${instance.version} on server "${server.name}"`,
          ]
      : [
          `Start Postgres ${SHARED_POSTGRES_VERSION} on server "${server.name}", shared by its apps, with at most ${formatMb(headroom.postgresMb)} of memory (${formatMb(Math.max(0, headroom.freeMb))} stays free)`,
        ]),
    `Create database "${name}" and role "${name}". The role owns only this database and cannot open the others`,
    `Set ${DATABASE_ENV_KEYS.join(", ")} for app "${target.appName}". Soroi Deploy stores the password encrypted and shows it once on the app page`,
    ...(replaced.length > 0
      ? [`Replace the app's current ${replaced.join(", ")}`]
      : []),
    "Only apps on this server can connect. No port opens to the internet",
    `Copy the database every night, encrypted, to the locked backup bucket. Each copy is kept ${OFFSITE_RETENTION_DAYS} days and nobody can delete it sooner`,
    ...(backups
      ? [
          `Also back up continuously, with point-in-time restore for ${SHARED_BACKUP_RETENTION_DAYS} days`,
        ]
      : []),
    target.live
      ? `Restart app "${target.appName}" with its current version, so it gets the database`
      : "The app's first deploy gets the database",
    "Free. It runs on the server you already pay for",
  ];
  return { server, instance, name, headroom, backups, effects };
}

// The SFTP repository in the server's own sub-account. Object Storage keys never reach an app
// server: tenants have root there, and those keys would open every tenant's backups.
export async function backupRepoFor(
  db: DbOrTx,
  instance: InstanceRow,
  box: SecretBox,
): Promise<PostgresBackupRepo | null> {
  if (!instance.backupAccountId) return null;
  const target = await backupTargetOf(db, instance.backupAccountId, box);
  // Sending null would turn archiving off without anyone asking for it.
  if (!target) throw refuse("The backup storage of this server is not ready.");
  return {
    type: "sftp",
    ...target,
    path: instance.backupRepoPath,
    cipherPass: box.decrypt(instance.encryptedBackupCipherPass),
    retentionDays: instance.backupRetentionDays,
  };
}

// Queues ensurePostgres. The sub-account password and cipher pass are sealed in the queue.
export async function queueEnsure(
  db: DbOrTx,
  instance: InstanceRow,
  loaded: Pick<LoadedDatabaseDeps, "box">,
  planId?: string,
  // Builds the image on the newest postgres:<version> and restarts on it: a minor update.
  refreshImage = false,
) {
  await queueHostCommand(
    db,
    {
      appServerId: instance.appServerId,
      command: {
        type: "ensurePostgres",
        instanceId: instance.id,
        version: instance.version as "16" | "17",
        memoryMb: instance.memoryMb,
        backup: await backupRepoFor(db, instance, loaded.box),
        ...(refreshImage ? { refreshImage: true } : {}),
      },
      planId,
    },
    loaded.box,
  );
}

export async function createReveal(
  db: DbOrTx,
  input: {
    database: AppDatabaseRow;
    actor: Actor;
    password: string;
    now: Date;
  },
  box: SecretBox,
) {
  const [row] = await db
    .insert(AppDatabaseReveal)
    .values({
      appDatabaseId: input.database.id,
      workspaceId: input.database.workspaceId,
      userId: userOf(input.actor),
      encryptedPassword: box.encrypt(input.password),
      expiresAt: new Date(input.now.getTime() + REVEAL_TTL_MS),
    })
    .returning({ id: AppDatabaseReveal.id });
  if (!row) throw new Error("Reveal insert returned no row.");
  return row.id;
}

// The server's shared Postgres: a new one when it has none, started again when it failed.
// The ensurePostgres command queues before anything that needs the instance.
export async function ensureInstance(
  db: DbOrTx,
  input: {
    workspaceId: string;
    appServerId: string;
    serverResourceId: string;
    planned: Awaited<ReturnType<typeof planSharedDatabase>>;
    planId?: string;
  },
  loaded: LoadedDatabaseDeps,
) {
  const { planned } = input;
  const now = loaded.now();
  let instance = planned.instance;
  let created = false;
  if (!instance) {
    const account = planned.backups
      ? await ensureBackupAccount(
          db,
          {
            appServerId: input.appServerId,
            workspaceId: input.workspaceId,
            location: planned.server.data.location,
          },
          loaded.backups,
        )
      : null;
    // A removed instance left its repository in the account, under its own cipher pass and
    // cluster. The new instance takes the account back and starts a repository of its own.
    const reused = account?.purgeAfter
      ? await keepBackupAccount(db, account.id)
      : null;
    const [inserted] = await db
      .insert(AppPostgres)
      .values({
        workspaceId: input.workspaceId,
        appServerId: input.appServerId,
        serverResourceId: input.serverResourceId,
        version: SHARED_POSTGRES_VERSION,
        memoryMb: planned.headroom.postgresMb,
        status: "provisioning",
        encryptedBackupCipherPass: loaded.box.encrypt(generatePassword()),
        backupAccountId: account?.id ?? null,
        backupRepoPath: reused ? freshRepoPath(now) : SHARED_REPO_PATH,
        backupRetentionDays: SHARED_BACKUP_RETENTION_DAYS,
      })
      .returning();
    if (!inserted) throw new Error("Postgres insert returned no row.");
    instance = inserted;
    created = true;
    await queueEnsure(db, instance, loaded, input.planId);
  } else if (instance.status === "failed") {
    const [again] = await db
      .update(AppPostgres)
      .set({ status: "provisioning", statusMessage: null })
      .where(eq(AppPostgres.id, instance.id))
      .returning();
    instance = again ?? instance;
    await queueEnsure(db, instance, loaded, input.planId);
  }
  return { instance, created };
}

// Starts the shared Postgres when the server has none, creates the app's database and role,
// and writes the connection env. The password exists in plain text only in this call.
export async function attachSharedDatabase(
  ctx: {
    db: DbOrTx;
    workspaceId: string;
    actor: Actor;
    planId?: string;
  },
  app: AppRow,
  loaded: LoadedDatabaseDeps & { apps: LoadedAppDeps },
) {
  if (!app.appServerId || !app.serverResourceId) {
    throw refuse(`App "${app.name}" has no server.`);
  }
  const { db } = ctx;
  const planned = await planSharedDatabase(db, ctx.workspaceId, {
    appServerId: app.appServerId,
    serverResourceId: app.serverResourceId,
    appName: app.name,
    appSlug: app.slug,
    appId: app.id,
    newAppMemoryMb: null,
    live: app.currentDeploymentId !== null,
  });
  const now = loaded.now();
  const { instance } = await ensureInstance(
    db,
    {
      workspaceId: ctx.workspaceId,
      appServerId: app.appServerId,
      serverResourceId: app.serverResourceId,
      planned,
      planId: ctx.planId,
    },
    loaded,
  );

  const password = generatePassword();
  const [database] = await db
    .insert(AppDatabase)
    .values({
      workspaceId: ctx.workspaceId,
      instanceId: instance.id,
      appId: app.id,
      kind: "app",
      name: planned.name,
      role: planned.name,
      encryptedPassword: loaded.box.encrypt(password),
      status: "creating",
    })
    .returning();
  if (!database) throw new Error("Database insert returned no row.");
  await queueHostCommand(
    db,
    {
      appServerId: app.appServerId,
      command: {
        type: "createAppDatabase",
        databaseId: database.id,
        database: database.name,
        role: database.role,
        password,
      },
      planId: ctx.planId,
    },
    loaded.box,
  );
  await setEnvValues(
    db,
    app.id,
    databaseEnv({ database: database.name, role: database.role, password }),
    loaded.box,
  );
  const revealId = await createReveal(
    db,
    { database, actor: ctx.actor, password, now },
    loaded.box,
  );
  const restart = await queueEnvRestart(
    db,
    { appId: app.id, userId: userOf(ctx.actor), planId: ctx.planId },
    { box: loaded.box, now },
  );
  return {
    appId: app.id,
    instanceId: instance.id,
    databaseId: database.id,
    database: database.name,
    user: database.role,
    host: POSTGRES_CONTAINER,
    port: SHARED_POSTGRES_PORT,
    envKeys: [...DATABASE_ENV_KEYS],
    revealId,
    restartDeploymentId: restart?.deployment?.id ?? null,
  };
}
