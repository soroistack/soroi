// The wire protocol between Dokkr and the on-server database agent.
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

// /etc/dokkr/agent.json. Dokkr writes it through cloud-init. The bootstrap token is removed once the agent has its long-lived token.
export const agentConfigSchema = z.object({
  baseUrl: z.url(),
  bootstrapToken: z.string().nullable(),
  mode: z.enum(["database", "test-restore"]),
  pgVersion: z.string().regex(/^\d{2}$/),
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

// The agent waits this long for commands in one poll. Dokkr answers earlier when a command arrives.
export const LONG_POLL_MS = 25_000;

const pgName = z
  .string()
  .regex(/^[a-z_][a-z0-9_]{0,62}$/, "Not a safe Postgres identifier.");

const isoTime = z.iso.datetime({ offset: true });

export const BACKUP_PART_BYTES = 4 * 1024 ** 3;
export const MAX_BACKUP_PARTS = 32;

const encryptedCopy = {
  urls: z.string().min(1),
  passphrase: z.string().min(1),
};

// Every command the agent runs. The agent refuses anything else.
// Fields named in COMMAND_SECRET_FIELDS are secrets: Dokkr stores them encrypted and never logs them.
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
  z.object({ type: z.literal("backupNow"), ...encryptedCopy }),
  z.object({ type: z.literal("minorUpgrade") }),
  z.object({
    type: z.literal("applyAccessConfig"),
    privateNetworkCidr: z.string().min(1),
    publicAccess: z.boolean(),
    allowedCidrs: z.array(z.string().min(1)).max(50),
    // Postgres reads listen_addresses only at start. Dokkr asks for a restart when the addresses change.
    restart: z.boolean(),
  }),
  z.object({ type: z.literal("resizeFilesystem") }),
  z.object({ type: z.literal("restore"), ...encryptedCopy }),
  z.object({ type: z.literal("testRestore"), ...encryptedCopy }),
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
  backupNow: ["urls", "passphrase"],
  minorUpgrade: [],
  applyAccessConfig: [],
  resizeFilesystem: [],
  restore: ["urls", "passphrase"],
  testRestore: ["urls", "passphrase"],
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
  // sha256 of the running binary. Dokkr compares it with the binary it serves.
  binarySha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .nullable(),
  metrics: agentMetricsSchema.nullable(),
  // Host agents send this instead of `metrics`.
  hostMetrics: hostMetricsSchema.nullable().optional(),
  // HOST_PROTOCOL_VERSION of a host agent. Agents before version 2 do not send it.
  hostProtocol: z.number().int().min(1).max(1000).optional(),
  // Commands the agent is still running. Dokkr does not send them again.
  running: z.array(z.uuid()).max(20),
  // Progress of the first-boot setup script. Dokkr sends commands only after it is done.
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

export const commandOutputSchema = z.union([
  z.object({ kind: z.literal("none") }),
  z.object({
    kind: z.literal("backup"),
    sizeBytes: z.number().int().min(1),
    parts: z.number().int().min(1).max(MAX_BACKUP_PARTS),
  }),
  z.object({
    kind: z.literal("testRestore"),
    tables: z.number().int().min(0),
    rows: z.number().int().min(0),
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
