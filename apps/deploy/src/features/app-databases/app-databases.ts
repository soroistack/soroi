import { z } from "zod/v4";
import {
  POSTGRES_CONTAINER,
  SHARED_POSTGRES_HOST_PORT,
  SHARED_POSTGRES_PORT,
  TUNNEL_SOCKET,
} from "~/features/app-databases/engine/shared-postgres";
import { pgIdentifierSchema } from "~/features/databases/databases";

// The shared Postgres on an app server: one container, one database and role per app.

export const APP_POSTGRES_STATUSES = [
  "provisioning",
  "ready",
  "failed",
  "removing",
] as const;
export type AppPostgresStatus = (typeof APP_POSTGRES_STATUSES)[number];

export const APP_DATABASE_STATUSES = [
  "creating",
  "ready",
  "failed",
  "deleting",
  "deleted",
] as const;
export type AppDatabaseStatus = (typeof APP_DATABASE_STATUSES)[number];

// app: the database the app's env points at. copy: a database copied out of a restored copy.
export const APP_DATABASE_KINDS = ["app", "copy"] as const;

export const POSTGRES_RESTORE_STATUSES = [
  "restoring",
  "ready",
  "failed",
  "dropping",
  "dropped",
] as const;
export type PostgresRestoreStatus = (typeof POSTGRES_RESTORE_STATUSES)[number];

export const SHARED_POSTGRES_VERSION = "17";
// The OS, Docker, Caddy and the agent need this much memory besides apps and Postgres.
export const SYSTEM_RESERVE_MB = 512;
export const SHARED_BACKUP_RETENTION_DAYS = 14;
export const FULL_BACKUP_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
export const DIFF_BACKUP_EVERY_MS = 24 * 60 * 60 * 1000;

export const DATABASE_ENV_KEYS = [
  "DATABASE_URL",
  "PGHOST",
  "PGPORT",
  "PGDATABASE",
  "PGUSER",
  "PGPASSWORD",
] as const;

// An eighth of the server's memory, between 256 MB and 2 GB: 512 MB on a 4 GB server.
export function defaultPostgresMemoryMb(serverMemoryMb: number) {
  const eighth = Math.floor(serverMemoryMb / 8 / 128) * 128;
  return Math.min(2048, Math.max(256, eighth));
}

export interface HeadroomInput {
  serverMemoryMb: number;
  // Each app counts with its measured memory when the agent reported it, else with its limit.
  apps: readonly { memoryLimitMb: number; usedMb: number | null }[];
  postgresMb: number;
  // A restored copy that runs next to the live instance.
  restoreMb?: number;
}

export function postgresHeadroom(input: HeadroomInput) {
  const appsMb = Math.round(
    input.apps.reduce((sum, app) => sum + (app.usedMb ?? app.memoryLimitMb), 0),
  );
  const restoreMb = input.restoreMb ?? 0;
  const freeMb =
    input.serverMemoryMb -
    SYSTEM_RESERVE_MB -
    appsMb -
    input.postgresMb -
    restoreMb;
  return {
    totalMb: input.serverMemoryMb,
    systemMb: SYSTEM_RESERVE_MB,
    appsMb,
    postgresMb: input.postgresMb,
    restoreMb,
    freeMb,
    fits: freeMb >= 0,
  };
}

export type Headroom = ReturnType<typeof postgresHeadroom>;

export function formatMb(mb: number, locale = "en") {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return mb >= 1024
    ? `${number.format(mb / 1024)} GB`
    : `${number.format(mb)} MB`;
}

const RESTORE_MOVES: Record<PostgresRestoreStatus, PostgresRestoreStatus[]> = {
  restoring: ["ready", "failed"],
  ready: ["dropping"],
  failed: ["dropping", "dropped"],
  dropping: ["dropped", "failed"],
  dropped: [],
};

// A restored copy: restoring → ready → dropping → dropped. A failed one is dropped too.
export function canMoveRestore(
  from: PostgresRestoreStatus,
  to: PostgresRestoreStatus,
) {
  return RESTORE_MOVES[from].includes(to);
}

// Restores that hold the side container. Only one at a time per server.
export const OPEN_RESTORE_STATUSES = [
  "restoring",
  "ready",
  "dropping",
] as const satisfies readonly PostgresRestoreStatus[];

const RESERVED = new Set(["postgres", "template0", "template1", "public"]);

function withSuffix(base: string, taken: ReadonlySet<string>) {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const suffix = `_${n}`;
    const name = `${base.slice(0, 63 - suffix.length)}${suffix}`;
    if (!taken.has(name)) return name;
  }
}

// "my-shop" becomes "my_shop". The role gets the same name.
export function databaseNameFor(slug: string, taken: ReadonlySet<string>) {
  let base = slug
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);
  if (!/^[a-z_]/.test(base) || base.startsWith("pg_") || RESERVED.has(base)) {
    base = `app_${base}`.slice(0, 50);
  }
  if (base === "" || base === "app_") base = "app";
  return withSuffix(base, taken);
}

// "shop" restored on 30 Oct 2026 becomes "shop_restored_20261030".
export function restoredCopyName(
  source: string,
  at: Date,
  taken: ReadonlySet<string>,
) {
  const day = at.toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = `_restored_${day}`;
  return withSuffix(`${source.slice(0, 50 - suffix.length)}${suffix}`, taken);
}

// The env vars an app gets. Libraries read DATABASE_URL; psql and many drivers read PG*.
export function databaseEnv(input: {
  database: string;
  role: string;
  password: string;
}): Record<(typeof DATABASE_ENV_KEYS)[number], string> {
  const url = `postgresql://${encodeURIComponent(input.role)}:${encodeURIComponent(input.password)}@${POSTGRES_CONTAINER}:${SHARED_POSTGRES_PORT}/${encodeURIComponent(input.database)}`;
  return {
    DATABASE_URL: url,
    PGHOST: POSTGRES_CONTAINER,
    PGPORT: String(SHARED_POSTGRES_PORT),
    PGDATABASE: input.database,
    PGUSER: input.role,
    PGPASSWORD: input.password,
  };
}

export const LOCAL_TUNNEL_PORT = 15432;

// The database is reachable only on the server. An SSH tunnel forwards a local port to its socket.
export function tunnelSnippets(input: {
  serverIp: string | null;
  database: string;
  role: string;
}) {
  const host = input.serverIp ?? "<server-ip>";
  return {
    ssh: `ssh -N -L ${LOCAL_TUNNEL_PORT}:${TUNNEL_SOCKET} root@${host}`,
    psql: `psql "postgresql://${input.role}@localhost:${LOCAL_TUNNEL_PORT}/${input.database}"`,
    url: `postgresql://${input.role}:PASSWORD@localhost:${LOCAL_TUNNEL_PORT}/${input.database}`,
  };
}

// The "over SSH" settings of TablePlus, DBeaver and DataGrip. They open the SSH connection themselves.
export function databaseAppSettings(input: {
  serverIp: string | null;
  database: string;
  role: string;
}) {
  return {
    sshHost: input.serverIp ?? "<server-ip>",
    sshUser: "root",
    host: "127.0.0.1",
    port: SHARED_POSTGRES_HOST_PORT,
    database: input.database,
    user: input.role,
  };
}

export interface ScheduledBackupEntry {
  type: "full" | "diff" | "incr";
  stoppedAt: string;
  error: boolean;
}

// Weekly full, daily diff. Null when the newest backup is recent enough.
export function nextScheduledBackup(
  backups: readonly ScheduledBackupEntry[],
  now: Date,
): "full" | "diff" | null {
  const good = backups.filter((backup) => !backup.error);
  const lastFull = good.filter((backup) => backup.type === "full").at(-1);
  if (
    !lastFull ||
    now.getTime() - Date.parse(lastFull.stoppedAt) >= FULL_BACKUP_EVERY_MS
  ) {
    return "full";
  }
  const last = good.at(-1);
  if (
    !last ||
    now.getTime() - Date.parse(last.stoppedAt) >= DIFF_BACKUP_EVERY_MS
  )
    return "diff";
  return null;
}

const appId = z.uuid().describe("The app ID from list_apps.");
const instanceId = z
  .uuid()
  .describe("The shared Postgres ID from list_app_databases.");

export const addDatabaseInput = z.object({ appId });

export const removeDatabaseInput = z.object({
  appId,
  database: pgIdentifierSchema
    .optional()
    .describe(
      "A restored copy to delete, e.g. shop_restored_20261030. Default: the app's own database and all its copies.",
    ),
});

export const rotateDatabasePasswordInput = z.object({ appId });

const ENV_KEY = /^[A-Z_][A-Z0-9_]*$/;

export const shareDatabaseInput = z.object({
  appId: appId.describe("The app that gets access. The app ID from list_apps."),
  fromAppId: appId.describe(
    "The app whose shared database it may use. Both apps must run on the same app server.",
  ),
  role: pgIdentifierSchema
    .optional()
    .describe(
      "Postgres role for the app, e.g. soroi_posts. Default: <app>_<database>. A role that exists already but that Soroi Deploy does not know (made by hand) gets a new password.",
    ),
  envKey: z
    .string()
    .regex(ENV_KEY, "Use capital letters, digits and underscores.")
    .max(128)
    .default("DATABASE_URL")
    .describe(
      "Env var of the app that gets the connection URL. Default: DATABASE_URL.",
    ),
  allowCreate: z
    .boolean()
    .default(false)
    .describe(
      "Also grant CREATE on the database, so the app can make its own schema there and run its migrations in it.",
    ),
});

export const unshareDatabaseInput = z.object({
  appId: appId.describe("The app that has access."),
  fromAppId: appId.describe("The app whose database it uses."),
});

// Why a role name cannot be an access role, or null. Dokkr's own names are checked against its tables.
export function accessRoleProblem(role: string) {
  if (RESERVED.has(role) || role.startsWith("pg_")) {
    return `Role "${role}" is reserved by Postgres.`;
  }
  return null;
}

// Why an env key cannot hold the URL, or null. ownDatabase: the app has a shared database of its own.
export function accessEnvKeyProblem(envKey: string, ownDatabase: boolean) {
  if (envKey.startsWith("PG")) {
    return `${envKey} would change how psql and drivers connect. Use a URL variable such as POSTGRES_URL.`;
  }
  if (
    ownDatabase &&
    (DATABASE_ENV_KEYS as readonly string[]).includes(envKey)
  ) {
    return `The app's own database sets ${envKey}. Use another env var, such as POSTGRES_URL.`;
  }
  return null;
}

// The URL in the env of an app with access. Same host and port as the app's own database URL.
export function databaseAccessUrl(input: {
  database: string;
  role: string;
  password: string;
}) {
  return databaseEnv(input).DATABASE_URL;
}

export const instanceIdInput = z.object({ instanceId });

export const sharedBackupNowInput = z.object({
  instanceId,
  type: z.enum(["full", "diff"]).default("full"),
});

export const restoreCopyInput = z
  .object({
    instanceId,
    targetTime: z.iso
      .datetime({ offset: true })
      .optional()
      .describe("Point in time to restore to, ISO 8601. Default: the latest."),
    backupLabel: z
      .string()
      .regex(/^\d{8}-\d{6}F(_\d{8}-\d{6}[DI])?$/, "Not a backup label.")
      .optional()
      .describe(
        "A backup label from list_app_databases. Restores that backup.",
      ),
  })
  .refine(
    (input) => !(input.targetTime && input.backupLabel),
    "Pick a point in time or a backup, not both.",
  );

export const copyFromRestoreInput = z.object({
  instanceId,
  database: pgIdentifierSchema.describe(
    "The database to copy out of the restored copy, e.g. shop.",
  ),
  name: pgIdentifierSchema
    .optional()
    .describe("Name of the new database. Default: <database>_restored_<date>."),
});

export const APP_DATABASE_OPERATIONS = [
  "app.add_database",
  "app.remove_database",
  "app.rotate_database_password",
  "app.share_database",
  "app.unshare_database",
  "postgres.backup_now",
  "postgres.restore_copy",
  "postgres.copy_database_from_restore",
  "postgres.drop_restore",
  "postgres.reset_backup_access",
  "postgres.remove_instance",
] as const;

export const planAppDatabaseInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("app.add_database"),
    input: addDatabaseInput,
  }),
  z.object({
    operation: z.literal("app.remove_database"),
    input: removeDatabaseInput,
  }),
  z.object({
    operation: z.literal("app.rotate_database_password"),
    input: rotateDatabasePasswordInput,
  }),
  z.object({
    operation: z.literal("app.share_database"),
    input: shareDatabaseInput,
  }),
  z.object({
    operation: z.literal("app.unshare_database"),
    input: unshareDatabaseInput,
  }),
  z.object({
    operation: z.literal("postgres.backup_now"),
    input: sharedBackupNowInput,
  }),
  z.object({
    operation: z.literal("postgres.restore_copy"),
    input: restoreCopyInput,
  }),
  z.object({
    operation: z.literal("postgres.copy_database_from_restore"),
    input: copyFromRestoreInput,
  }),
  z.object({
    operation: z.literal("postgres.drop_restore"),
    input: instanceIdInput,
  }),
  z.object({
    operation: z.literal("postgres.reset_backup_access"),
    input: instanceIdInput,
  }),
  z.object({
    operation: z.literal("postgres.remove_instance"),
    input: instanceIdInput,
  }),
]);

export const revealAppDatabaseInput = z.object({ revealId: z.uuid() });
