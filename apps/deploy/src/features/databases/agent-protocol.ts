// The wire protocol between Orbit and the on-server database agent.
// The agent (agent/) imports this file too. Keep it free of server-only imports.
import { z } from "zod/v4";
import {
  hostCommandOutputSchema,
  hostCommandSchema,
  hostMetricsSchema,
} from "~/features/apps/host-protocol";

export const AGENT_PROTOCOL_VERSION = 1;

export const AGENT_MODES = ["database", "test-restore", "host"] as const;
export type AgentMode = (typeof AGENT_MODES)[number];

// /etc/orbit/agent.json. Orbit writes it through cloud-init. The bootstrap token is removed once the agent has its long-lived token.
export const agentConfigSchema = z.object({
  baseUrl: z.url(),
  bootstrapToken: z.string().nullable(),
  mode: z.enum(["database", "test-restore"]),
  pgVersion: z.string().regex(/^\d{2}$/),
  stanza: z.string().regex(/^[a-z][a-z0-9_-]{0,62}$/),
  privateNetworkCidr: z.string().nullable(),
  volumeDevice: z.string().nullable(),
});

export type AgentConfigFile = z.infer<typeof agentConfigSchema>;

// The same file on an app server. Host commands come from features/apps/host-protocol.ts.
export const hostAgentConfigSchema = z.object({
  baseUrl: z.url(),
  bootstrapToken: z.string().nullable(),
  mode: z.literal("host"),
});

export type HostAgentConfigFile = z.infer<typeof hostAgentConfigSchema>;

// The agent waits this long for commands in one poll. Orbit answers earlier when a command arrives.
export const LONG_POLL_MS = 25_000;

const pgName = z
  .string()
  .regex(/^[a-z_][a-z0-9_]{0,62}$/, "Not a safe Postgres identifier.");

const isoTime = z.iso.datetime({ offset: true });

export const restoreTargetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("latest") }),
  z.object({ type: z.literal("time"), time: isoTime }),
  z.object({ type: z.literal("backup"), label: z.string().min(1).max(64) }),
]);

export type RestoreTarget = z.infer<typeof restoreTargetSchema>;

// Every command the agent runs. The agent refuses anything else.
// Fields named in COMMAND_SECRET_FIELDS are secrets: Orbit stores them encrypted and never logs them.
export const agentCommandSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("createDatabase"),
    database: pgName,
    owner: pgName,
  }),
  z.object({
    type: z.literal("createUser"),
    role: pgName,
    password: z.string().min(16).max(256),
    database: pgName.nullable(),
    createDb: z.boolean(),
    createRole: z.boolean(),
  }),
  z.object({
    type: z.literal("rotatePassword"),
    role: pgName,
    password: z.string().min(16).max(256),
  }),
  z.object({ type: z.literal("restart") }),
  z.object({
    type: z.literal("backupNow"),
    backupType: z.enum(["full", "diff", "incr"]),
  }),
  z.object({ type: z.literal("minorUpgrade") }),
  z.object({
    type: z.literal("applyAccessConfig"),
    privateNetworkCidr: z.string().min(1),
    publicAccess: z.boolean(),
    allowedCidrs: z.array(z.string().min(1)).max(50),
    // Postgres reads listen_addresses only at start. Orbit asks for a restart when the addresses change.
    restart: z.boolean(),
  }),
  z.object({ type: z.literal("resizeFilesystem") }),
  z.object({
    type: z.literal("restore"),
    // pgbackrest.conf of the source repository, with its S3 keys and cipher pass.
    sourceRepoConfig: z.string().min(1),
    sourceStanza: pgName,
    target: restoreTargetSchema,
  }),
  z.object({
    type: z.literal("testRestore"),
    sourceRepoConfig: z.string().min(1),
    sourceStanza: pgName,
    targets: z
      .array(
        z.object({
          name: z.string().min(1).max(40),
          target: restoreTargetSchema,
        }),
      )
      .min(1)
      .max(4),
  }),
]);

export type AgentCommand = z.infer<typeof agentCommandSchema>;
export type AgentCommandType = AgentCommand["type"];

export const AGENT_COMMAND_TYPES = [
  "createDatabase",
  "createUser",
  "rotatePassword",
  "restart",
  "backupNow",
  "minorUpgrade",
  "applyAccessConfig",
  "resizeFilesystem",
  "restore",
  "testRestore",
] as const satisfies readonly AgentCommandType[];

export const COMMAND_SECRET_FIELDS = {
  createDatabase: [],
  createUser: ["password"],
  rotatePassword: ["password"],
  restart: [],
  backupNow: [],
  minorUpgrade: [],
  applyAccessConfig: [],
  resizeFilesystem: [],
  restore: ["sourceRepoConfig"],
  testRestore: ["sourceRepoConfig"],
} as const satisfies Record<AgentCommandType, readonly string[]>;

// Only these commands may run on a test-restore worker. Database servers refuse testRestore.
export const COMMANDS_BY_MODE = {
  database: [
    "createDatabase",
    "createUser",
    "rotatePassword",
    "restart",
    "backupNow",
    "minorUpgrade",
    "applyAccessConfig",
    "resizeFilesystem",
    "restore",
  ],
  "test-restore": ["testRestore"],
  host: [],
} as const satisfies Record<AgentMode, readonly AgentCommandType[]>;

export const commandEnvelopeSchema = z.object({
  id: z.uuid(),
  command: agentCommandSchema,
});

export type CommandEnvelope = z.infer<typeof commandEnvelopeSchema>;

export const hostCommandEnvelopeSchema = z.object({
  id: z.uuid(),
  command: hostCommandSchema,
});

export type HostCommandEnvelope = z.infer<typeof hostCommandEnvelopeSchema>;

export const sentinelSchema = z.object({
  seq: z.number().int().min(0),
  writtenAt: isoTime,
});

export const agentMetricsSchema = z.object({
  collectedAt: isoTime,
  postgres: z.object({
    up: z.boolean(),
    version: z.string().max(200).nullable(),
    inRecovery: z.boolean(),
    connections: z.number().int().min(0),
    maxConnections: z.number().int().min(0),
    databases: z
      .array(
        z.object({ name: z.string().max(63), sizeBytes: z.number().min(0) }),
      )
      .max(500),
  }),
  disk: z
    .object({
      path: z.string().max(200),
      totalBytes: z.number().min(0),
      usedBytes: z.number().min(0),
    })
    .nullable(),
  backup: z.object({
    // Raw `pgbackrest info --output=json`. Orbit parses it with parsePgbackrestInfo.
    info: z.unknown().nullable(),
    lastArchivedAt: isoTime.nullable(),
    lastFailedArchiveAt: isoTime.nullable(),
    failedArchiveCount: z.number().int().min(0),
  }),
  sentinel: sentinelSchema.nullable(),
});

export type AgentMetrics = z.infer<typeof agentMetricsSchema>;

export const bootstrapRequestSchema = z.object({
  bootstrapToken: z.string().min(20).max(200),
  agentVersion: z.string().min(1).max(100),
  mode: z.enum(AGENT_MODES),
});

export const bootstrapResponseSchema = z.object({
  agentToken: z.string().min(20),
  pollIntervalMs: z.number().int().min(1000),
});

export const pollRequestSchema = z.object({
  agentVersion: z.string().min(1).max(100),
  // sha256 of the running binary. Orbit compares it with the binary it serves.
  binarySha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .nullable(),
  metrics: agentMetricsSchema.nullable(),
  // Host agents send this instead of `metrics`.
  hostMetrics: hostMetricsSchema.nullable().optional(),
  // HOST_PROTOCOL_VERSION of a host agent. Agents before version 2 do not send it.
  hostProtocol: z.number().int().min(1).max(1000).optional(),
  // Commands the agent is still running. Orbit does not send them again.
  running: z.array(z.uuid()).max(20),
  // Progress of the first-boot setup script. Orbit sends commands only after it is done.
  setup: z.object({
    state: z.enum(["running", "done", "failed"]),
    step: z.string().max(40),
  }),
});

export type PollRequest = z.infer<typeof pollRequestSchema>;

export const pollResponseSchema = z.object({
  commands: z.array(
    z.union([commandEnvelopeSchema, hostCommandEnvelopeSchema]),
  ),
  update: z
    .object({ sha256: z.string().regex(/^[0-9a-f]{64}$/), path: z.string() })
    .nullable(),
});

export type PollResponse = z.infer<typeof pollResponseSchema>;

export const testRestoreCheckSchema = z.object({
  name: z.string(),
  target: restoreTargetSchema,
  ok: z.boolean(),
  error: z.string().max(4000).nullable(),
  restoredBackup: z.string().nullable(),
  amcheckOk: z.boolean(),
  amcheckOutput: z.string().max(4000),
  sentinel: z
    .object({
      rows: z.number().int().min(0),
      maxSeq: z.number().int().min(0).nullable(),
      maxWrittenAt: isoTime.nullable(),
      gapless: z.boolean(),
      checksumsOk: z.boolean(),
    })
    .nullable(),
  tableCounts: z
    .array(
      z.object({
        database: z.string(),
        table: z.string(),
        rows: z.number().int().min(0),
      }),
    )
    .max(2000),
  durationMs: z.number().int().min(0),
});

export type TestRestoreCheck = z.infer<typeof testRestoreCheckSchema>;

export const commandOutputSchema = z.union([
  z.object({ kind: z.literal("none") }),
  z.object({
    kind: z.literal("backup"),
    label: z.string().nullable(),
  }),
  z.object({
    kind: z.literal("restore"),
    restoredBackup: z.string().nullable(),
  }),
  z.object({
    kind: z.literal("testRestore"),
    checks: z.array(testRestoreCheckSchema),
  }),
  z.object({
    kind: z.literal("access"),
    listenAddresses: z.array(z.string()),
  }),
]);

export type CommandOutput = z.infer<typeof commandOutputSchema>;

export const resultRequestSchema = z.object({
  commandId: z.uuid(),
  ok: z.boolean(),
  // Never contains secrets. The agent strips command output to a short tail.
  error: z.string().max(4000).nullable(),
  output: z.union([commandOutputSchema, hostCommandOutputSchema]),
});

export type ResultRequest = z.infer<typeof resultRequestSchema>;

// The sentinel table the agent writes in the "postgres" database. Test restores check it.
export const SENTINEL_SCHEMA = "orbit";
export const SENTINEL_TABLE = "restore_sentinel";
// Postgres archives a WAL segment at least this often, so point-in-time restores stay current.
export const ARCHIVE_TIMEOUT_SECONDS = 300;
export const SENTINEL_INTERVAL_MS = ARCHIVE_TIMEOUT_SECONDS * 1000;
