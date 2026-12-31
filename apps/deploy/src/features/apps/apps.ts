import type {
  BuildKind,
  BuildSettings,
  HostCommand,
} from "~/features/apps/host-protocol";
import { z } from "zod/v4";
import { moveAppInput } from "~/features/apps/app-move";
import { buildSettingsSchema } from "~/features/apps/host-protocol";

export const APP_STATUSES = [
  "new",
  "deploying",
  "live",
  "failed",
  "stopped",
] as const;
export type AppStatus = (typeof APP_STATUSES)[number];

export const SOURCE_MODES = ["git", "image"] as const;
export type SourceMode = (typeof SOURCE_MODES)[number];

export const GIT_PROVIDERS = ["github", "gitlab"] as const;
export type GitProvider = (typeof GIT_PROVIDERS)[number];

export const DEPLOYMENT_TRIGGERS = [
  "push",
  "manual",
  "ci",
  "rollback",
  // Runs the live image again with changed env, e.g. after a database password rotation.
  "restart",
  // Builds or pulls the live version on the server the app moves to.
  "move",
  // Dokkr builds the live commit again for a runtime patch, e.g. Node 22.12.1.
  "patch",
] as const;
export type DeploymentTrigger = (typeof DEPLOYMENT_TRIGGERS)[number];

export const DEPLOYMENT_STATUSES = [
  "queued",
  "building",
  "releasing",
  "live",
  "failed",
  "cancelled",
  "superseded",
] as const;
export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

// A deployment in one of these states holds the app's build slot.
export const ACTIVE_DEPLOYMENT_STATUSES = [
  "building",
  "releasing",
] as const satisfies readonly DeploymentStatus[];

export const FINAL_DEPLOYMENT_STATUSES = [
  "live",
  "failed",
  "cancelled",
  "superseded",
] as const satisfies readonly DeploymentStatus[];

export const APP_DOMAIN_STATUSES = ["pending_dns", "active", "error"] as const;
export type AppDomainStatus = (typeof APP_DOMAIN_STATUSES)[number];

// dokkr: Dokkr hosts the zone and writes the records. external: the user points the domain at the server.
export const DOMAIN_DNS_MODES = ["dokkr", "external"] as const;

export const APP_SERVER_STATUSES = ["provisioning", "ready", "failed"] as const;
export type AppServerStatus = (typeof APP_SERVER_STATUSES)[number];

export const MAX_ENV_VARS = 200;
export const MAX_APP_DOMAINS = 50;
export const DEFAULT_APP_PORT = 3000;

// Common ports, as quick picks. Each app has its own container, so apps never clash on a port.
export const APP_PORT_SUGGESTIONS = [
  { value: "3000", detail: "Node, Next.js, Nitro, Bun" },
  { value: "8080", detail: "Go, Java, many images" },
  { value: "8000", detail: "Python, Laravel, Django" },
  { value: "5000", detail: "Flask" },
  { value: "4321", detail: "Astro" },
  { value: "80", detail: "nginx, static sites" },
] as const;
export const DEFAULT_APP_MEMORY_MB = 512;
export const DEFAULT_APP_CPUS = 1;
// auto: the app takes free memory and CPU when it needs them and gives way to reserved apps.
// reserved: memoryMb and cpus are kept free for the app and are also its limits.
export const APP_RESOURCE_MODES = ["auto", "reserved"] as const;
export type AppResourceMode = (typeof APP_RESOURCE_MODES)[number];
export const DEFAULT_APP_RESOURCE_MODE: AppResourceMode = "auto";

export const ENV_KEY_PATTERN = /^[A-Z_][A-Z0-9_]*$/;
export const envKeySchema = z
  .string()
  .max(128)
  .regex(
    ENV_KEY_PATTERN,
    "Use upper-case letters, digits and underscores. Start with a letter or underscore.",
  );
// The agent writes an env file, so a value cannot hold a line break.
export const envValueSchema = z
  .string()
  .max(32_768)
  .refine(
    (value) => !/[\r\n]/.test(value),
    "A value cannot contain line breaks.",
  );

export const appNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(40, "Use at most 40 characters.")
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    "Use lowercase letters, digits and hyphens. Start and end with a letter or digit.",
  );

const appId = z.uuid().describe("The app ID from list_apps.");
const commitSha = z
  .string()
  .regex(/^[0-9a-f]{40}$/, "Use the full 40-character commit SHA.");
const branchSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[^\s~^:?*[\\]+$/, "Not a valid branch name.");
const repoSchema = z
  .string()
  .trim()
  .min(3)
  .max(255)
  .regex(
    /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+$/,
    'Use the repository path, e.g. "acme/web".',
  );
export const imageRefSchema = z
  .string()
  .trim()
  .min(1)
  .max(512)
  .regex(/^[a-z0-9][\w./:@-]*$/i, "Not a valid image reference.");

// The registry host of an image reference. Docker Hub images have none.
export function registryOf(image: string) {
  const [first, ...rest] = image.split("/");
  if (
    first &&
    rest.length > 0 &&
    (first.includes(".") || first.includes(":") || first === "localhost")
  ) {
    return first;
  }
  return "docker.io";
}

export const DEFAULT_REGISTRY_HOST = "ghcr.io";

export const registryHostSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(255)
  .regex(/^[a-z0-9.-]+(:\d{1,5})?$/, 'Use the registry host, e.g. "ghcr.io".');

// The shared Postgres listens on 15432 (loopback only). Below 1024 are SSH, HTTP and HTTPS.
const SERVER_PORTS = [15432];
const MAIL_PORT = 25;

const runtimeFields = {
  port: z
    .int()
    .min(1)
    .max(65_535)
    .describe(
      "The port the app listens on inside its container. Soroi Deploy sets PORT to it.",
    ),
  healthCheckPath: z
    .string()
    .startsWith("/")
    .max(255)
    .describe("Path that answers 2xx or 3xx when the app is healthy."),
  resourceMode: z
    .enum(APP_RESOURCE_MODES)
    .describe(
      "auto: the app uses free memory and CPU when it needs them, good for apps that idle and sometimes spike. reserved: memoryMb and cpus are guaranteed to the app and are also its limits.",
    ),
  memoryMb: z
    .int()
    .min(64)
    .max(65_536)
    .describe(
      "Memory in MB that a reserved app gets and may not exceed. Auto apps ignore it.",
    ),
  cpus: z
    .number()
    .min(0.1)
    .max(64)
    .describe(
      "CPU cores a reserved app gets and may not exceed, e.g. 0.5. Auto apps ignore it.",
    ),
  releaseCommand: z
    .string()
    .trim()
    .max(2_000)
    .nullable()
    .describe(
      "Runs once in the new version before traffic moves, e.g. database migrations. Null for none.",
    ),
  dataPath: z
    .string()
    .trim()
    .max(255)
    .regex(
      /^\/[\w./-]*$/,
      "Use an absolute path inside the container, e.g. /app/data.",
    )
    .refine((path) => path !== "/" && !path.split("/").includes(".."), {
      message: "Use a folder below /, e.g. /app/data.",
    })
    .nullable()
    .describe(
      "Folder inside the container whose files survive deploys and restarts, e.g. /app/data. Null for none.",
    ),
  publicPorts: z
    .array(
      z.object({
        port: z
          .int()
          .refine((port) => port >= 1024 || port === MAIL_PORT, {
            message: `Use a port from 1024, or ${MAIL_PORT} for incoming mail.`,
          })
          .max(65_535)
          .refine((port) => !SERVER_PORTS.includes(port), {
            message: `Ports ${SERVER_PORTS.join(", ")} are taken by the server.`,
          }),
        protocol: z.enum(["tcp", "udp"]),
      }),
    )
    .max(8)
    .refine(
      (ports) =>
        new Set(ports.map((p) => `${p.port}/${p.protocol}`)).size ===
        ports.length,
      { message: "Each port and protocol only once." },
    )
    .describe(
      'Raw TCP or UDP ports the server publishes past the web proxy, for media or game servers, e.g. LiveKit\'s [{port: 7881, protocol: "tcp"}, {port: 7882, protocol: "udp"}]. From 1024, or 25 for an app that receives mail. The container listens on the same port. Each port works for one app per server, and the server\'s firewall must allow it. An app with public ports stops its old version before the new one starts, so its deploys have a few seconds of downtime.',
    ),
  // No defaults: a patch that names one field must not reset the others.
  build: z
    .object({
      mode: buildSettingsSchema.shape.mode.unwrap().optional(),
      dockerfilePath: buildSettingsSchema.shape.dockerfilePath
        .unwrap()
        .optional(),
      buildCommand: buildSettingsSchema.shape.buildCommand,
      startCommand: buildSettingsSchema.shape.startCommand.describe(
        "Git apps: the start command Railpack bakes in, or a replacement for the Dockerfile's CMD. Image apps: replaces the CMD of every CI image. Empty string: none.",
      ),
      rootDirectory: buildSettingsSchema.shape.rootDirectory
        .unwrap()
        .optional(),
    })
    .describe(
      "Build settings. mode auto uses the repo's Dockerfile when it has one, else detects the language. Image apps take only startCommand: CI builds their images.",
    ),
};

// What an app keeps in app.build: the build settings, plus the start command that a switch to
// CI images cleared, so a switch back to git restores it.
export type AppBuildSettings = BuildSettings & { gitStartCommand?: string };

// Build settings that only a build on the server uses. Image apps ignore them.
export const GIT_ONLY_BUILD_SETTINGS = {
  mode: "build mode",
  rootDirectory: "root directory",
  dockerfilePath: "Dockerfile path",
  buildCommand: "build command",
} as const satisfies Partial<Record<keyof BuildSettings, string>>;
export type GitOnlyBuildSetting = keyof typeof GIT_ONLY_BUILD_SETTINGS;

const BUILD_MODE_LABELS: Record<BuildSettings["mode"], string> = {
  auto: "auto (Dockerfile, else detect the language)",
  dockerfile: "Dockerfile",
  railpack: "detect the language (Railpack)",
};

// The git build settings that stop applying when CI builds the images, as plan text.
export function gitOnlyBuildLines(build: BuildSettings) {
  const lines = [`build mode ${BUILD_MODE_LABELS[build.mode]}`];
  if (build.rootDirectory !== ".") {
    lines.push(`root directory ${build.rootDirectory}`);
  }
  if (build.mode !== "railpack" && build.dockerfilePath !== "Dockerfile") {
    lines.push(`Dockerfile path ${build.dockerfilePath}`);
  }
  if (build.buildCommand) lines.push(`build command \`${build.buildCommand}\``);
  return lines;
}

// Whether a git app's start command still fits the images CI builds. Railpack bakes the start
// command into its image, so it never replaced a CMD and points at Railpack's file layout.
export function startCommandFitsImages(
  build: BuildSettings,
  liveBuildKind: BuildKind | null,
) {
  if (liveBuildKind) return liveBuildKind !== "railpack";
  return build.mode !== "railpack";
}

export const gitSourceInput = z.object({
  kind: z.literal("git"),
  connectionId: z
    .uuid()
    .describe("The git connection ID from list_apps or the apps settings."),
  repo: repoSchema.describe('Repository path, e.g. "acme/web".'),
  branch: branchSchema.describe("Branch to deploy. Pushes to it deploy."),
});

export const imageSourceInput = z.object({
  kind: z.literal("image"),
  image: imageRefSchema
    .optional()
    .describe(
      "Optional first image to deploy, e.g. ghcr.io/acme/web:latest. Later images come from CI through the deploy hook.",
    ),
});

const deployOnPushSchema = z
  .boolean()
  .describe(
    "Git apps: true deploys every push to the branch. false deploys only by hand (deploy_app, the UI or the CI deploy hook). Image apps: true deploys each image CI sends at once. false keeps the newest image waiting until deploy_app deploys it.",
  );

export const createAppInput = z.object({
  serverId: z
    .uuid()
    .describe(
      "Soroi Deploy ID of an app server. Apps run only on app servers.",
    ),
  name: appNameSchema.describe(
    'App name, e.g. "shop". Unique in the workspace.',
  ),
  source: z.discriminatedUnion("kind", [gitSourceInput, imageSourceInput]),
  port: runtimeFields.port.default(DEFAULT_APP_PORT),
  healthCheckPath: runtimeFields.healthCheckPath.default("/"),
  resourceMode: runtimeFields.resourceMode.default(DEFAULT_APP_RESOURCE_MODE),
  memoryMb: runtimeFields.memoryMb.default(DEFAULT_APP_MEMORY_MB),
  cpus: runtimeFields.cpus.default(DEFAULT_APP_CPUS),
  releaseCommand: runtimeFields.releaseCommand.default(null),
  dataPath: runtimeFields.dataPath.default(null),
  publicPorts: runtimeFields.publicPorts.default([]),
  build: runtimeFields.build.default({}),
  deployNow: z
    .boolean()
    .default(true)
    .describe(
      "Deploy the branch head (or the given image) right after creating the app.",
    ),
  deployOnPush: deployOnPushSchema.default(true),
  database: z
    .enum(["none", "shared"])
    .default("none")
    .describe(
      "shared: give the app its own Postgres database on the server's shared Postgres (free, backed up), with DATABASE_URL and PG* set before the first deploy. Recommended for small apps. For a dedicated database server (paid), use create_database instead and set DATABASE_URL with set_app_env.",
    ),
});

export const updateAppSettingsInput = z.object({
  appId,
  branch: branchSchema.optional(),
  port: runtimeFields.port.optional(),
  healthCheckPath: runtimeFields.healthCheckPath.optional(),
  resourceMode: runtimeFields.resourceMode.optional(),
  memoryMb: runtimeFields.memoryMb.optional(),
  cpus: runtimeFields.cpus.optional(),
  releaseCommand: runtimeFields.releaseCommand.optional(),
  dataPath: runtimeFields.dataPath.optional(),
  publicPorts: runtimeFields.publicPorts.optional(),
  build: runtimeFields.build.optional(),
  deployOnPush: deployOnPushSchema.optional(),
});

export const changeSourceInput = z.object({
  appId,
  source: z.discriminatedUnion("kind", [
    z
      .object({
        kind: z.literal("image"),
        startCommand: z
          .enum(["keep", "clear"])
          .optional()
          .describe(
            "What happens to the app's start command, which would replace the CMD of every CI image. keep: it does. clear: each image runs its own CMD; a switch back to git restores the command. Default: clear when Railpack built the live version, else keep. The plan says which.",
          ),
      })
      .describe(
        "Run images that the user's CI builds and sends to the deploy hook. Soroi Deploy stops building on the server.",
      ),
    z
      .object({
        kind: z.literal("git"),
        connectionId: gitSourceInput.shape.connectionId
          .optional()
          .describe(
            "The git connection ID. Default: the connection the app had before.",
          ),
        repo: repoSchema
          .optional()
          .describe(
            'Repository path, e.g. "acme/web". Default: the repository the app had before.',
          ),
        branch: branchSchema
          .optional()
          .describe(
            "Branch to deploy. Default: the branch the app had before.",
          ),
      })
      .describe("Build the repository on the app's server again."),
  ]),
});

// The Actions secret that .github/workflows/images.yml reads for this app.
export function defaultCiSecretName(slug: string) {
  return `DOKKR_DEPLOY_TOKEN_${slug.replaceAll("-", "_").toUpperCase()}`;
}

export const connectCiInput = z.object({
  appId,
  repo: repoSchema.describe(
    'The GitHub repository whose Actions deploy the app, e.g. "acme/web".',
  ),
  secretName: z
    .string()
    .trim()
    .max(100)
    .regex(/^(?!GITHUB_)[A-Za-z_][A-Za-z0-9_]*$/i, {
      message:
        "Use letters, digits and underscores. Do not start with a digit or GITHUB_.",
    })
    .optional()
    .describe(
      "Name of the Actions secret. Default: DOKKR_DEPLOY_TOKEN_<APP SLUG>, upper case, dashes as underscores.",
    ),
  connectionId: gitSourceInput.shape.connectionId
    .optional()
    .describe(
      "The GitHub connection that sees the repository. Default: the workspace's only GitHub connection.",
    ),
});

// The operation input. The values wait in the in-request stash under valuesRef.
export const setEnvInput = z.object({
  appId,
  keys: z.array(envKeySchema).min(1).max(MAX_ENV_VARS),
  valuesRef: z.uuid(),
});

// What the UI and the set_app_env tool send. Values never reach an operation input.
export const setEnvRequest = z.object({
  appId,
  vars: z
    .record(envKeySchema, envValueSchema)
    .refine((vars) => Object.keys(vars).length > 0, "Add a variable.")
    .refine(
      (vars) => Object.keys(vars).length <= MAX_ENV_VARS,
      `At most ${MAX_ENV_VARS} variables.`,
    )
    .describe('Variables to set, e.g. {"API_URL": "https://…"}.'),
});

export const unsetEnvInput = z.object({
  appId,
  keys: z.array(envKeySchema).min(1).max(MAX_ENV_VARS),
});

export const domainNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .regex(
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
    "Enter a domain like shop.example.com.",
  );

export const addDomainInput = z.object({
  appId,
  domain: domainNameSchema.describe("e.g. shop.example.com or example.com."),
  dns: z
    .enum(DOMAIN_DNS_MODES)
    .default("external")
    .describe(
      "dokkr: Soroi Deploy hosts the DNS zone (made if missing) and points the domain at the server. external: the user points the domain at the server's IP at their own DNS host.",
    ),
});

export const removeDomainInput = z.object({
  appId,
  domain: domainNameSchema,
});

export const deployAppInput = z.object({
  appId,
  commitSha: commitSha
    .optional()
    .describe("A commit to deploy. Default: the head of the app's branch."),
});

export const rollbackAppInput = z.object({
  appId,
  deploymentId: z
    .uuid()
    .describe(
      "An earlier deployment that went live, from list_deployments. Its image runs again.",
    ),
});

export const appIdInput = z.object({ appId });

export const NEW_APP_NEEDS_APPROVAL =
  "A new app runs new code on a server and needs approval in Soroi Deploy.";

export const APP_OPERATIONS = [
  "app.create",
  "app.update_settings",
  "app.change_source",
  "app.unset_env",
  "app.add_domain",
  "app.remove_domain",
  "app.deploy",
  "app.rollback",
  "app.restart",
  "app.stop",
  "app.delete",
  "app.move",
] as const;

export const planAppInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("app.create"), input: createAppInput }),
  z.object({
    operation: z.literal("app.update_settings"),
    input: updateAppSettingsInput,
  }),
  z.object({
    operation: z.literal("app.change_source"),
    input: changeSourceInput,
  }),
  z.object({ operation: z.literal("app.unset_env"), input: unsetEnvInput }),
  z.object({ operation: z.literal("app.add_domain"), input: addDomainInput }),
  z.object({
    operation: z.literal("app.remove_domain"),
    input: removeDomainInput,
  }),
  z.object({ operation: z.literal("app.deploy"), input: deployAppInput }),
  z.object({ operation: z.literal("app.rollback"), input: rollbackAppInput }),
  z.object({ operation: z.literal("app.restart"), input: appIdInput }),
  z.object({ operation: z.literal("app.stop"), input: appIdInput }),
  z.object({ operation: z.literal("app.delete"), input: appIdInput }),
  z.object({ operation: z.literal("app.move"), input: moveAppInput }),
]);

export const ciDeployRequest = z.object({
  image: imageRefSchema,
  commitSha: commitSha.optional(),
  message: z.string().max(2_000).optional(),
  // The app's slug or ID. A workspace CI token needs it; an app token may send its own app.
  app: z.string().trim().min(1).max(100).optional(),
});

// A workspace CI token's name and the apps it may deploy.
export const ciTokenAppIds = z.array(z.uuid()).min(1).max(200);

export const createCiTokenInput = z.object({
  name: z.string().trim().min(1).max(80),
  appIds: ciTokenAppIds,
});

export const setCiTokenAppsInput = z.object({
  tokenId: z.uuid(),
  appIds: ciTokenAppIds,
});

// An image CI sent to an image app with deployOnPush off. deploy_app deploys it.
export interface PendingImage {
  image: string;
  commitSha: string | null;
  message: string | null;
  // ISO time Dokkr received it.
  receivedAt: string;
}

export const deploymentsListInput = z.object({
  appId: z.uuid(),
  cursor: z.uuid().nullish(),
  limit: z.int().min(1).max(100).default(20),
});

// "My Shop!" becomes "my-shop". Container, network and Caddy names use it.
export function slugify(name: string) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug === "" ? "app" : slug;
}

// "refs/heads/main" is "main". Tags and other refs are null.
export function branchOfRef(ref: string) {
  return ref.startsWith("refs/heads/") ? ref.slice("refs/heads/".length) : null;
}

export function shortSha(sha: string | null) {
  return sha ? sha.slice(0, 7) : null;
}

export const HOST_COMMAND_TYPES = [
  "deployApp",
  "rollbackApp",
  "restartApp",
  "stopApp",
  "removeApp",
  "applyRoutes",
  "pruneImages",
  "ensurePostgres",
  "createAppDatabase",
  "dropAppDatabase",
  "rotateAppDatabasePassword",
  "grantDatabaseAccess",
  "revokeDatabaseAccess",
  "backupPostgres",
  "restorePostgresCopy",
  "copyDatabaseFromRestore",
  "dropPostgresRestore",
  "uploadPostgresDumps",
  "removePostgres",
  "exportAppData",
  "importAppData",
  "removeAppData",
  "uploadAppData",
] as const satisfies readonly HostCommand["type"][];

// GitLab's OAuth redirect URI is BASE_URL plus this path.
export const GITLAB_REDIRECT_PATH = "/api/git/gitlab/callback";
