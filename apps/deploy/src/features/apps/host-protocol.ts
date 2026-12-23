import { z } from "zod/v4";

// Contract between Dokkr and the agent on an app server ("host" mode). The agent imports this file,
// so it must stay free of server-only imports. Transport (bootstrap, poll, result) is shared with
// the database agent in features/databases/agent-protocol.ts.

// 2 adds the shared Postgres commands (POSTGRES_HOST_COMMANDS) and the optional `postgres` metrics block.
// 3 changes ensurePostgres: backups go to an SFTP repository (a Storage Box sub-account), not S3.
// 4 adds uploadPostgresDumps. 5 adds removePostgres and the app move commands.
// 6: Dokkr sends commands only to agents that report the current version.
// 7 adds uploadAppData (locked copies of persistent folders).
// 8 adds grantDatabaseAccess and revokeDatabaseAccess (an app's role in another app's database).
// 9 adds publicPorts to the app runtime.
export const HOST_PROTOCOL_VERSION = 9;

const id = z.uuid();
const port = z.int().min(1).max(65_535);
const envVars = z.record(
  z.string().regex(/^[A-Z_][A-Z0-9_]*$/),
  z.string().max(32_768),
);

export const appRuntimeSchema = z.object({
  id,
  // Container, network and Caddy name. Lowercase letters, digits and hyphens.
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/),
  port,
  // Missing from a Dokkr that predates auto mode: those apps ran with reserved limits.
  resourceMode: z.enum(["auto", "reserved"]).default("reserved"),
  memoryMb: z.int().min(64).max(65_536),
  cpus: z.number().min(0.1).max(64),
  healthCheckPath: z.string().startsWith("/").max(255).default("/"),
  // Mounts the app's Docker volume here. Null or missing: no persistent folder.
  dataPath: z.string().startsWith("/").max(255).nullish(),
  // True: the app has a database on the shared Postgres, so Postgres joins the app's network.
  // Missing from commands queued before this field: the agent then connects Postgres.
  sharedDatabase: z.boolean().optional(),
  // Published on the same port of every server address, past Caddy. For media and game
  // servers that need raw TCP or UDP, e.g. LiveKit.
  publicPorts: z
    .array(z.object({ port, protocol: z.enum(["tcp", "udp"]) }))
    .max(8)
    .default([]),
});
export type PublicPort = AppRuntime["publicPorts"][number];
export type AppRuntime = z.infer<typeof appRuntimeSchema>;

export const deploySourceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("git"),
    repoUrl: z.url(),
    ref: z.string().min(1).max(255),
    commitSha: z.string().regex(/^[0-9a-f]{40}$/),
    // Short-lived token from the GitHub App installation or GitLab OAuth. Secret.
    cloneToken: z.string().min(1),
  }),
  z.object({
    kind: z.literal("image"),
    // A pushed image from the user's own CI, e.g. ghcr.io/acme/web:3f9a1c2.
    image: z.string().min(1).max(512),
    registryUser: z.string().max(255).optional(),
    // Secret.
    registryPassword: z.string().optional(),
  }),
]);
export type DeploySource = z.infer<typeof deploySourceSchema>;

export const buildSettingsSchema = z.object({
  // auto: Dockerfile when the repo has one, else Railpack detection.
  mode: z.enum(["auto", "dockerfile", "railpack"]).default("auto"),
  dockerfilePath: z.string().max(255).default("Dockerfile"),
  buildCommand: z.string().max(2_000).optional(),
  startCommand: z.string().max(2_000).optional(),
  rootDirectory: z.string().max(255).default("."),
});
export type BuildSettings = z.infer<typeof buildSettingsSchema>;

export const routeSchema = z.object({
  domain: z.string().min(1).max(253),
  appSlug: z.string(),
  port,
});
export type Route = z.infer<typeof routeSchema>;

const pgName = z
  .string()
  .regex(/^[a-z_][a-z0-9_]{0,62}$/, "Not a safe Postgres identifier.");
const postgresVersion = z.enum(["16", "17"]);
const postgresMemoryMb = z.int().min(128).max(65_536);
const isoTime = z.iso.datetime({ offset: true });

// One OpenSSH public host key without host name or comment, e.g. "ssh-ed25519 AAAAC3Nza…".
export const sshHostKeySchema = z
  .string()
  .max(2_000)
  .regex(
    /^(ssh-ed25519|ecdsa-sha2-nistp(256|384|521)|ssh-rsa) [A-Za-z0-9+/]+={0,2}$/,
    "Not an OpenSSH host key line.",
  );

// The pgBackRest repository of a server's shared Postgres: the server's own Storage Box sub-account,
// reached over SFTP. The sub-account sees only its own home folder. Password and cipher pass are secrets.
// Strict: a stray field, such as an Object Storage key, fails the parse instead of passing through.
export const postgresBackupRepoSchema = z.strictObject({
  type: z.literal("sftp"),
  host: z.string().regex(/^[a-z0-9.-]{1,253}$/),
  port,
  user: z.string().regex(/^[a-z0-9_-]{1,64}$/),
  // Lets the agent install its own public key. pgBackRest itself logs in with the key only.
  password: z.string().min(12).max(128),
  // The agent pins these in known_hosts. Any other host key fails the connection.
  hostKeys: z.array(sshHostKeySchema).min(1).max(10),
  // A new number makes the agent replace its key pair and the authorized key.
  credentialVersion: z.int().min(1),
  path: z.string().regex(/^\/[A-Za-z0-9/_-]{1,200}$/),
  cipherPass: z.string().min(20).max(256),
  retentionDays: z.int().min(1).max(365),
});
export type PostgresBackupRepo = z.infer<typeof postgresBackupRepoSchema>;

export const postgresRestoreTargetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("latest") }),
  z.object({ type: z.literal("time"), time: isoTime }),
  z.object({
    type: z.literal("backup"),
    label: z.string().regex(/^\d{8}-\d{6}F(_\d{8}-\d{6}[DI])?$/),
  }),
]);
export type PostgresRestoreTarget = z.infer<typeof postgresRestoreTargetSchema>;

const postgresCommandSchemas = [
  // Starts or updates the shared Postgres container. Safe to send again.
  z.object({
    type: z.literal("ensurePostgres"),
    instanceId: id,
    version: postgresVersion,
    memoryMb: postgresMemoryMb,
    // Null: Dokkr has no backup storage for this server. WAL is not archived.
    backup: postgresBackupRepoSchema.nullable(),
    // Builds the image again on the newest postgres:<version>, e.g. for a minor release, and restarts
    // Postgres when the image changed. Agents that send host facts know it; older ones ignore it.
    refreshImage: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("createAppDatabase"),
    databaseId: id,
    database: pgName,
    role: pgName,
    // Secret. The agent sends Postgres only its SCRAM verifier.
    password: z.string().min(16).max(256),
  }),
  z.object({
    type: z.literal("dropAppDatabase"),
    databaseId: id,
    database: pgName,
    // Null keeps the role, e.g. when only a restored copy goes.
    role: pgName.nullable(),
  }),
  z.object({
    type: z.literal("rotateAppDatabasePassword"),
    databaseId: id,
    role: pgName,
    password: z.string().min(16).max(256),
  }),
  // A login role in another app's database. It owns nothing there: the owner grants table rights.
  // A role that exists already (made by hand) gets the new password.
  z.object({
    type: z.literal("grantDatabaseAccess"),
    accessId: id,
    database: pgName,
    role: pgName,
    // Secret. The agent sends Postgres only its SCRAM verifier.
    password: z.string().min(16).max(256),
    // Also CREATE on the database, so the app can make its own schema.
    allowCreate: z.boolean(),
  }),
  // Gives what the role owns in the database to the database owner, then drops the role.
  z.object({
    type: z.literal("revokeDatabaseAccess"),
    accessId: id,
    database: pgName,
    role: pgName,
  }),
  z.object({
    type: z.literal("backupPostgres"),
    instanceId: id,
    backupType: z.enum(["full", "diff"]),
  }),
  // Restores the backups into the side container dokkr-postgres-restore. The live instance is not touched.
  z.object({
    type: z.literal("restorePostgresCopy"),
    restoreId: id,
    version: postgresVersion,
    memoryMb: postgresMemoryMb,
    target: postgresRestoreTargetSchema,
  }),
  z.object({
    type: z.literal("copyDatabaseFromRestore"),
    databaseId: id,
    restoreId: id,
    source: pgName,
    database: pgName,
    owner: pgName,
  }),
  z.object({ type: z.literal("dropPostgresRestore"), restoreId: id }),
  // Host protocol 4. Dumps databases, encrypts each with gpg and PUTs it to a presigned URL in the
  // locked bucket. The agent never holds a storage key. Secret: the URLs and the passphrase.
  z.object({
    type: z.literal("uploadPostgresDumps"),
    instanceId: id,
    dumps: z
      .array(z.object({ database: pgName, url: z.url() }))
      .min(1)
      .max(500),
    passphrase: z.string().min(16).max(512),
  }),
  // Host protocol 5. Stops and removes the shared Postgres and its data directory. The agent
  // refuses while the instance still has a database of its own.
  z.object({ type: z.literal("removePostgres"), instanceId: id }),
] as const;

// Commands that agents before host protocol 4 cannot parse.
export const PROTOCOL_4_HOST_COMMANDS = ["uploadPostgresDumps"] as const;
// Moving an app to another server. Files pass through Dokkr's relay (/api/agent/move-file), never
// through storage keys: the agent sends its own token and the move's transfer token, both secret.
const transferToken = z.string().min(32).max(200);

export const MOVE_FILE_KINDS = ["database", "volume"] as const;
export type MoveFileKind = (typeof MOVE_FILE_KINDS)[number];
export const TRANSFER_TOKEN_HEADER = "x-dokkr-transfer-token";

// PUT by the old server, GET by the new one. Both send their agent token as Bearer.
export function moveFilePath(moveId: string, kind: MoveFileKind) {
  return `/api/agent/move-file/${moveId}/${kind}`;
}
const movePassphrase = z.string().min(16).max(512);
const appSlug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/);

const moveCommandSchemas = [
  // Dumps the app's database and packs its persistent folder, encrypts each with gpg and sends it
  // to Dokkr. The app is stopped first, so nothing writes while this runs.
  z.object({
    type: z.literal("exportAppData"),
    moveId: id,
    appSlug,
    // The app's database on this server's shared Postgres. Null: none.
    database: pgName.nullable(),
    // True: the app has a persistent folder (its Docker volume).
    volume: z.boolean(),
    transferToken,
    passphrase: movePassphrase,
  }),
  // Fetches what exportAppData sent, restores the database into the empty one Dokkr created and
  // unpacks the folder into the app's volume. Safe to send again: it starts both from empty.
  z.object({
    type: z.literal("importAppData"),
    moveId: id,
    appSlug,
    database: z.object({ name: pgName, owner: pgName }).nullable(),
    volume: z.boolean(),
    transferToken,
    passphrase: movePassphrase,
  }),
  // Deletes the app's Docker volume after the app moved away.
  z.object({ type: z.literal("removeAppData"), appSlug }),
] as const;

// The largest presigned upload. One S3 PUT takes at most 5 GiB.
export const MAX_DATA_COPY_BYTES_LIMIT = 5 * 2 ** 30;

// Host protocol 7. Packs each app's persistent folder, encrypts it with gpg and PUTs it to a
// presigned URL in the locked bucket. The agent never holds a storage key. Secret: the URLs and
// the passphrase. A folder larger than maxBytes is skipped.
const dataCopyCommandSchema = z.object({
  type: z.literal("uploadAppData"),
  copies: z
    .array(z.object({ appSlug, url: z.url() }))
    .min(1)
    .max(200),
  passphrase: movePassphrase,
  maxBytes: z.int().min(1).max(MAX_DATA_COPY_BYTES_LIMIT),
});

export const DATA_COPY_RESULT_STATUSES = [
  "uploaded",
  "failed",
  "skipped",
] as const;

// Commands that agents before host protocol 5 cannot parse.
export const PROTOCOL_5_HOST_COMMANDS = [
  "removePostgres",
  ...moveCommandSchemas.map((schema) => schema.shape.type.value),
] as const;

// Host protocol 2. Dokkr holds these back from agents that report an older protocol.
export const POSTGRES_HOST_COMMANDS = postgresCommandSchemas.map(
  (schema) => schema.shape.type.value,
);

export const hostCommandSchema = z.discriminatedUnion("type", [
  ...postgresCommandSchemas,
  ...moveCommandSchemas,
  dataCopyCommandSchema,
  z.object({
    type: z.literal("deployApp"),
    deploymentId: id,
    app: appRuntimeSchema,
    source: deploySourceSchema,
    build: buildSettingsSchema,
    // Runs once in the new image before traffic moves, e.g. database migrations.
    releaseCommand: z.string().max(2_000).optional(),
    // Secret: values are encrypted while queued.
    env: envVars,
    domains: z.array(z.string().max(253)).max(50),
  }),
  z.object({
    type: z.literal("rollbackApp"),
    deploymentId: id,
    app: appRuntimeSchema,
    // The image an earlier deployment produced. Kept on the server until pruned.
    image: z.string().min(1).max(512),
    env: envVars,
  }),
  z.object({ type: z.literal("restartApp"), appSlug: z.string() }),
  z.object({ type: z.literal("stopApp"), appSlug: z.string() }),
  z.object({ type: z.literal("removeApp"), appSlug: z.string() }),
  z.object({ type: z.literal("applyRoutes"), routes: z.array(routeSchema) }),
  z.object({
    type: z.literal("pruneImages"),
    keepPerApp: z.int().min(1).max(20),
  }),
]);
export type HostCommand = z.infer<typeof hostCommandSchema>;

// Fields encrypted in the command queue and never logged.
export const HOST_COMMAND_SECRET_PATHS = [
  "source.cloneToken",
  "source.registryPassword",
  "env",
  "password",
  "backup",
  "dumps",
  "passphrase",
  "transferToken",
  "copies",
] as const;

// A runtime in a built or pulled image, e.g. { tool: "node", version: "22.12.0" }. source says where
// Railpack read the version, e.g. "package.json > engines > node". requested is what it asked for, e.g. "22".
export const runtimeFactSchema = z.object({
  tool: z.string().regex(/^[a-z0-9-]{1,32}$/),
  version: z.string().regex(/^\d+(\.\d+){0,3}$/),
  source: z.string().max(200).nullable(),
  requested: z.string().max(100).nullable().default(null),
});
export type RuntimeFact = z.infer<typeof runtimeFactSchema>;

export const BUILD_KINDS = ["dockerfile", "railpack", "image"] as const;
export type BuildKind = (typeof BUILD_KINDS)[number];

export const hostCommandOutputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({
    kind: z.literal("deploy"),
    image: z.string(),
    imageDigest: z.string().optional(),
    durationMs: z.int().min(0),
    // Missing on rollbacks and from older agents.
    buildKind: z.enum(BUILD_KINDS).optional(),
    runtimes: z.array(runtimeFactSchema).max(20).optional(),
  }),
  z.object({ kind: z.literal("postgres"), version: z.string().max(200) }),
  z.object({
    kind: z.literal("postgresBackup"),
    label: z.string().max(64).nullable(),
  }),
  z.object({
    kind: z.literal("postgresRestore"),
    restoredBackup: z.string().max(64).nullable(),
    databases: z
      .array(
        z.object({ name: z.string().max(63), sizeBytes: z.number().min(0) }),
      )
      .max(500),
  }),
  z.object({
    kind: z.literal("postgresCopy"),
    sizeBytes: z.number().min(0),
  }),
  // exportAppData and importAppData: the size of each encrypted file. Null: nothing of that kind.
  z.object({
    kind: z.literal("appData"),
    databaseBytes: z.number().min(0).nullable(),
    volumeBytes: z.number().min(0).nullable(),
  }),
  // uploadAppData: one entry per app, in the command's order.
  z.object({
    kind: z.literal("appDataCopies"),
    copies: z
      .array(
        z.object({
          appSlug: z.string().max(63),
          status: z.enum(DATA_COPY_RESULT_STATUSES),
          // The encrypted archive. For a skipped folder: its size on disk, when known.
          sizeBytes: z.number().min(0),
          error: z.string().max(500).nullable(),
        }),
      )
      .max(200),
  }),
  z.object({
    kind: z.literal("postgresDumps"),
    dumps: z
      .array(
        z.object({
          database: z.string().max(63),
          ok: z.boolean(),
          sizeBytes: z.number().min(0),
          error: z.string().max(500).nullable(),
        }),
      )
      .max(500),
  }),
]);
export type HostCommandOutput = z.infer<typeof hostCommandOutputSchema>;

export const LOG_STREAMS = ["build", "release", "deploy", "runtime"] as const;

// POST /api/agent/deployment-log. Sent in order; seq lets Dokkr drop duplicates after a retry.
export const deploymentLogRequestSchema = z.object({
  deploymentId: id,
  stream: z.enum(LOG_STREAMS),
  seq: z.int().min(0),
  lines: z.array(z.string().max(4_000)).min(1).max(500),
});
export type DeploymentLogRequest = z.infer<typeof deploymentLogRequestSchema>;

// stdout and stderr come from the app. "dokkr" lines come from the agent: exits, skipped lines.
export const APP_LOG_STREAMS = ["stdout", "stderr", "dokkr"] as const;
export const MAX_APP_LOG_LINES_PER_REQUEST = 2_000;

// POST /api/agent/app-logs. What running app containers print, oldest line first per batch.
// batchId lets Dokkr drop a batch it already stored after a retry.
export const appLogRequestSchema = z.object({
  batches: z
    .array(
      z.object({
        batchId: id,
        appSlug: appRuntimeSchema.shape.slug,
        // The container's dokkr.deployment label. Null for a container without one.
        deploymentId: id.nullable(),
        lines: z
          .array(
            z.object({
              at: isoTime,
              stream: z.enum(APP_LOG_STREAMS),
              text: z.string().max(4_000),
              // Only on "dokkr" lines. Dokkr guesses the level of app lines from their text.
              level: z.enum(["error", "warn", "info"]).optional(),
            }),
          )
          .min(1)
          .max(MAX_APP_LOG_LINES_PER_REQUEST),
      }),
    )
    .min(1)
    .max(50)
    .refine(
      (batches) =>
        batches.reduce((sum, batch) => sum + batch.lines.length, 0) <=
        MAX_APP_LOG_LINES_PER_REQUEST,
      "Too many lines in one request.",
    ),
});
export type AppLogRequest = z.infer<typeof appLogRequestSchema>;

// The shared Postgres on an app server. Absent when the server has none.
export const postgresMetricsSchema = z.object({
  up: z.boolean(),
  version: z.string().max(200).nullable(),
  memoryBytes: z.number().min(0),
  memoryLimitBytes: z.number().min(0),
  connections: z.int().min(0),
  maxConnections: z.int().min(0),
  databases: z
    .array(
      z.object({
        name: z.string().max(63),
        sizeBytes: z.number().min(0),
        connections: z.int().min(0),
      }),
    )
    .max(500),
  lastArchivedAt: isoTime.nullable(),
  lastFailedArchiveAt: isoTime.nullable(),
  lastBackup: z
    .object({
      label: z.string().max(64),
      type: z.enum(["full", "diff", "incr"]),
      stoppedAt: isoTime,
    })
    .nullable(),
  // Raw `pgbackrest info --output=json`, sent at most every few minutes. Dokkr parses it.
  backupInfo: z.unknown().optional(),
  // The side container of a restored copy.
  restoreRunning: z.boolean(),
});
export type PostgresMetrics = z.infer<typeof postgresMetricsSchema>;

// Source packages whose installed version the agent reports. The vulnerabilities page compares them
// with the fixed versions in Ubuntu's notices. "linux" is the kernel. Docker and Caddy come from their own repositories.
export const HOST_WATCHED_PACKAGES = [
  "linux",
  "openssl",
  "openssh",
  "sudo",
  "systemd",
  "glibc",
  "curl",
  "nginx",
  "redis",
  "docker-ce",
  "containerd.io",
  "caddy",
] as const;

const debVersion = z.string().max(100);

// The server's own system. The agent reads it about once an hour.
export const hostFactsSchema = z.object({
  osId: z.string().max(50),
  osVersion: z.string().max(50),
  // uname -r, e.g. "6.8.0-48-generic".
  kernel: z.string().max(100),
  pendingSecurityUpdates: z.int().min(0),
  rebootRequired: z.boolean(),
  // From /var/run/reboot-required.pkgs, e.g. "linux-image-6.8.0-49-generic".
  rebootPackages: z.array(z.string().max(100)).max(50),
  // Source package → installed version, only HOST_WATCHED_PACKAGES.
  packages: z.record(z.string().max(64), debVersion),
  // The newest unattended-upgrades runs from the apt history, newest first.
  upgrades: z
    .array(
      z.object({
        at: isoTime,
        packages: z
          .array(
            z.object({
              name: z.string().max(100),
              from: debVersion.nullable(),
              to: debVersion,
            }),
          )
          .max(40),
      }),
    )
    .max(10),
  readAt: isoTime,
});
export type HostFacts = z.infer<typeof hostFactsSchema>;

// What the agent sees of who gets into the server. Dokkr alerts on new logins and changed files.
export const hostSecuritySchema = z.object({
  // sshd "Accepted" lines of the last minutes, oldest first. The agent repeats them until they
  // age out, so a failed poll loses none. Dokkr skips logins it has seen.
  sshLogins: z
    .array(
      z.object({
        at: isoTime,
        user: z.string().max(100),
        from: z.string().max(100),
        method: z.string().max(100),
        // "ED25519 SHA256:…" for a key login.
        key: z.string().max(200).nullable(),
      }),
    )
    .max(20),
  // sha256 of authorized_keys, the sshd config, local sites and the agent binary, by path.
  // Null until the first read.
  files: z
    .record(z.string().max(255), z.string().regex(/^[0-9a-f]{64}$/))
    .nullable(),
});
export type HostSecurity = z.infer<typeof hostSecuritySchema>;

// Sent with every heartbeat from a host agent.
export const hostMetricsSchema = z.object({
  cpuPercent: z.number().min(0),
  memoryUsedBytes: z.int().min(0),
  memoryTotalBytes: z.int().min(0),
  diskUsedBytes: z.int().min(0),
  diskTotalBytes: z.int().min(0),
  // Older agents send no free space and no app sizes.
  diskFreeBytes: z.int().min(0).optional(),
  apps: z.array(
    z.object({
      appSlug: z.string(),
      state: z.enum(["running", "starting", "restarting", "exited", "missing"]),
      image: z.string().nullable(),
      cpuPercent: z.number().min(0),
      memoryBytes: z.int().min(0),
      memoryLimitBytes: z.int().min(0),
      restarts: z.int().min(0),
      imageBytes: z.int().min(0).optional(),
      dataBytes: z.int().min(0).optional(),
    }),
  ),
  postgres: postgresMetricsSchema.optional(),
  // Absent from agents before automatic patching, and until the first read.
  host: hostFactsSchema.optional(),
  // Absent from agents before security alerts. Optional, so no new host protocol version.
  security: hostSecuritySchema.optional(),
});
export type HostMetrics = z.infer<typeof hostMetricsSchema>;
