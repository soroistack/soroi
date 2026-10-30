import { z } from "zod/v4";

// Contract between Orbit and the agent on an app server ("host" mode). The agent imports this file,
// so it must stay free of server-only imports. Transport (bootstrap, poll, result) is shared with
// the database agent in features/databases/agent-protocol.ts.

export const HOST_PROTOCOL_VERSION = 1;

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
  memoryMb: z.int().min(64).max(65_536),
  cpus: z.number().min(0.1).max(64),
  healthCheckPath: z.string().startsWith("/").max(255).default("/"),
});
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

export const hostCommandSchema = z.discriminatedUnion("type", [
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
] as const;

export const hostCommandOutputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({
    kind: z.literal("deploy"),
    image: z.string(),
    imageDigest: z.string().optional(),
    durationMs: z.int().min(0),
  }),
]);
export type HostCommandOutput = z.infer<typeof hostCommandOutputSchema>;

export const LOG_STREAMS = ["build", "release", "deploy", "runtime"] as const;

// POST /api/agent/deployment-log. Sent in order; seq lets Orbit drop duplicates after a retry.
export const deploymentLogRequestSchema = z.object({
  deploymentId: id,
  stream: z.enum(LOG_STREAMS),
  seq: z.int().min(0),
  lines: z.array(z.string().max(4_000)).min(1).max(500),
});
export type DeploymentLogRequest = z.infer<typeof deploymentLogRequestSchema>;

// Sent with every heartbeat from a host agent.
export const hostMetricsSchema = z.object({
  cpuPercent: z.number().min(0),
  memoryUsedBytes: z.int().min(0),
  memoryTotalBytes: z.int().min(0),
  diskUsedBytes: z.int().min(0),
  diskTotalBytes: z.int().min(0),
  apps: z.array(
    z.object({
      appSlug: z.string(),
      state: z.enum(["running", "starting", "restarting", "exited", "missing"]),
      image: z.string().nullable(),
      cpuPercent: z.number().min(0),
      memoryBytes: z.int().min(0),
      memoryLimitBytes: z.int().min(0),
      restarts: z.int().min(0),
    }),
  ),
});
export type HostMetrics = z.infer<typeof hostMetricsSchema>;
