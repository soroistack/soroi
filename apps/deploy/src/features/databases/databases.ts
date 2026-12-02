import { z } from "zod/v4";
import { LOCATION_CODES } from "~/features/locations/locations";
import { parseCidr } from "~/features/networks/ip-ranges";

export const DATABASE_ENGINES = ["postgres"] as const;
export const POSTGRES_VERSIONS = ["16", "17"] as const;

export const DATABASE_STATUSES = [
  "provisioning",
  "available",
  "degraded",
  "restoring",
  "stopped",
  "failed",
  "deleting",
  "deleted",
] as const;

export const BACKUP_TYPES = ["full", "diff", "incr"] as const;

export const RESTORE_STATUSES = [
  "provisioning",
  "restoring",
  "done",
  "failed",
] as const;

export const TEST_RESTORE_STATUSES = [
  "scheduled",
  "running",
  "passed",
  "failed",
] as const;

export const AGENT_COMMAND_STATUSES = [
  "pending",
  "sent",
  "done",
  "failed",
] as const;

export type DatabaseEngine = (typeof DATABASE_ENGINES)[number];
export type PostgresVersion = (typeof POSTGRES_VERSIONS)[number];
export type DatabaseStatus = (typeof DATABASE_STATUSES)[number];
export type BackupType = (typeof BACKUP_TYPES)[number];
export type RestoreStatus = (typeof RESTORE_STATUSES)[number];
export type TestRestoreStatus = (typeof TEST_RESTORE_STATUSES)[number];
export type AgentCommandStatus = (typeof AGENT_COMMAND_STATUSES)[number];

// Server type plus volume size. The server type sets CPU and RAM. The volume holds the data.
export const DATABASE_SIZES = {
  small: { serverType: "cx23", volumeGb: 20 },
  medium: { serverType: "cx33", volumeGb: 50 },
  large: { serverType: "cx43", volumeGb: 100 },
  xlarge: { serverType: "cx53", volumeGb: 250 },
} as const;

export type DatabaseSize = keyof typeof DATABASE_SIZES;
export const DATABASE_SIZE_NAMES = Object.keys(DATABASE_SIZES) as [
  DatabaseSize,
  ...DatabaseSize[],
];

export const POSTGRES_PORT = 5432;
export const DEFAULT_DATABASE_NAME = "app";
export const ADMIN_ROLE_NAME = "app_admin";
export const DEFAULT_BACKUP_RETENTION_DAYS = 14;
// How long the old database stays stopped after a switch-over before Dokkr deletes it.
export const SWITCH_OVER_KEEP_DAYS = 7;
export const MAX_ALLOWED_CIDRS = 20;

const MIN_VOLUME_GB = 10;
const MAX_VOLUME_GB = 10_240;

export const databaseNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(40, "Use at most 40 characters.")
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    "Use lowercase letters, digits and hyphens. Start and end with a letter or digit.",
  );

const RESERVED_ROLE_NAMES = new Set([
  "postgres",
  "public",
  "template0",
  "template1",
  "dokkr",
  "dokkr_agent",
]);

// Postgres identifiers that Dokkr creates. Lowercase only, so they never need case-sensitive quoting.
export const pgIdentifierSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(63, "Postgres names have at most 63 characters.")
  .regex(
    /^[a-z_][a-z0-9_]*$/,
    "Use lowercase letters, digits and underscores. Start with a letter or underscore.",
  )
  .refine((name) => !name.startsWith("pg_"), "Names cannot start with pg_.")
  .refine(
    (name) => !RESERVED_ROLE_NAMES.has(name),
    "This name is reserved by Soroi Deploy.",
  );

export const cidrSchema = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    const parsed = parseCidr(value);
    if (!parsed.ok) ctx.addIssue({ code: "custom", message: parsed.reason });
  });

const databaseId = z
  .uuid()
  .describe("The Soroi Deploy ID of the managed database.");

export const createDatabaseInput = z.object({
  name: databaseNameSchema.describe("Name of the managed database, e.g. main."),
  version: z
    .enum(POSTGRES_VERSIONS)
    .default("17")
    .describe("Postgres major version."),
  size: z
    .enum(DATABASE_SIZE_NAMES)
    .default("small")
    .describe(
      "small: CX23 + 20 GB, medium: CX33 + 50 GB, large: CX43 + 100 GB, xlarge: CX53 + 250 GB.",
    ),
  volumeGb: z
    .number()
    .int()
    .min(MIN_VOLUME_GB)
    .max(MAX_VOLUME_GB)
    .optional()
    .describe("Data volume size in GB. Defaults to the size preset."),
  location: z
    .enum(LOCATION_CODES)
    .describe("Location code, e.g. fsn1. Backups stay in the same region."),
  networkId: z
    .uuid()
    .optional()
    .describe(
      "Soroi Deploy ID of a private network. Default: the workspace network with a subnet in the location, or a new one.",
    ),
  publicAccess: z
    .boolean()
    .default(false)
    .describe("Open port 5432 to allowedCidrs on the internet. TLS only."),
  allowedCidrs: z
    .array(cidrSchema)
    .max(MAX_ALLOWED_CIDRS)
    .default([])
    .describe("CIDR ranges that may connect when publicAccess is on."),
  backupRetentionDays: z
    .number()
    .int()
    .min(7)
    .max(35)
    .default(DEFAULT_BACKUP_RETENTION_DAYS)
    .describe("Days of point-in-time recovery to keep."),
});

export const databaseIdInput = z.object({ id: databaseId });

export const resizeDatabaseInput = z.object({
  id: databaseId,
  volumeGb: z
    .number()
    .int()
    .min(MIN_VOLUME_GB)
    .max(MAX_VOLUME_GB)
    .optional()
    .describe("New volume size in GB. Volumes only grow."),
  serverType: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(40)
    .optional()
    .describe("New server type. Needs a restart with downtime."),
});

export const rotatePasswordInput = z.object({
  id: databaseId,
  role: pgIdentifierSchema
    .optional()
    .describe("Role whose password changes. Default: the admin role."),
});

export const createDatabaseInDatabaseInput = z.object({
  id: databaseId,
  database: pgIdentifierSchema.describe("Name of the new Postgres database."),
  owner: pgIdentifierSchema
    .optional()
    .describe("Owner role. Default: the admin role."),
});

export const createUserInput = z.object({
  id: databaseId,
  role: pgIdentifierSchema.describe("Name of the new Postgres role."),
  database: pgIdentifierSchema
    .optional()
    .describe("Database the role gets full access to."),
});

export const setPublicAccessInput = z.object({
  id: databaseId,
  publicAccess: z.boolean(),
  allowedCidrs: z.array(cidrSchema).max(MAX_ALLOWED_CIDRS).default([]),
});

export const backupNowInput = z.object({
  id: databaseId,
  type: z.enum(BACKUP_TYPES).default("full"),
});

export const restoreDatabaseInput = z
  .object({
    id: databaseId.describe("The database whose backups to restore."),
    name: databaseNameSchema.describe("Name of the new, restored database."),
    targetTime: z.iso
      .datetime({ offset: true })
      .optional()
      .describe("Point in time to restore to, ISO 8601."),
    backupLabel: z
      .string()
      .regex(/^\d{8}-\d{6}F(_\d{8}-\d{6}[DI])?$/, "Not a backup label.")
      .optional()
      .describe("A backup label from list_backups. Restores that backup."),
  })
  .refine(
    (input) => !(input.targetTime && input.backupLabel),
    "Pick a point in time or a backup, not both.",
  );

export const switchOverInput = z.object({
  id: databaseId.describe("The restored database that becomes the primary."),
});

export const DATABASE_OPERATIONS = [
  "database.create",
  "database.delete",
  "database.restart",
  "database.resize",
  "database.rotate_password",
  "database.create_database",
  "database.create_user",
  "database.set_public_access",
  "database.backup_now",
  "database.restore",
  "database.switch_over",
] as const;

export const planDatabaseInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("database.create"),
    input: createDatabaseInput,
  }),
  z.object({ operation: z.literal("database.delete"), input: databaseIdInput }),
  z.object({
    operation: z.literal("database.restart"),
    input: databaseIdInput,
  }),
  z.object({
    operation: z.literal("database.resize"),
    input: resizeDatabaseInput,
  }),
  z.object({
    operation: z.literal("database.rotate_password"),
    input: rotatePasswordInput,
  }),
  z.object({
    operation: z.literal("database.create_database"),
    input: createDatabaseInDatabaseInput,
  }),
  z.object({
    operation: z.literal("database.create_user"),
    input: createUserInput,
  }),
  z.object({
    operation: z.literal("database.set_public_access"),
    input: setPublicAccessInput,
  }),
  z.object({
    operation: z.literal("database.backup_now"),
    input: backupNowInput,
  }),
  z.object({
    operation: z.literal("database.restore"),
    input: restoreDatabaseInput,
  }),
  z.object({
    operation: z.literal("database.switch_over"),
    input: switchOverInput,
  }),
]);

export const revealCredentialsInput = z.object({ revealId: z.uuid() });

// The connection string without the password. The UI adds the password once, after a reveal.
export function connectionUri(info: {
  host: string;
  port: number;
  database: string;
  user: string;
}) {
  return `postgresql://${encodeURIComponent(info.user)}@${info.host}:${info.port}/${encodeURIComponent(info.database)}?sslmode=require`;
}
