import type { ResourceStatus } from "~/ui/resource-status";
import { z } from "zod/v4";
import { MAX_RESOURCE_NAME_LENGTH } from "~/features/cloud-resources/cloud-resources";
import { MAX_TENANT_FIREWALLS_PER_SERVER } from "~/features/firewalls/firewalls";
import { LOCATION_CODES } from "~/features/locations/locations";

// Hetzner server names must be valid hostnames (RFC 1123). Dokkr adds the workspace prefix.
export const serverNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(
    MAX_RESOURCE_NAME_LENGTH,
    `Use at most ${MAX_RESOURCE_NAME_LENGTH} characters.`,
  )
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    "Use lowercase letters, digits and hyphens. Start and end with a letter or digit.",
  );

const serverId = z.uuid().describe("The Dokkr ID of the server.");

// Hetzner limits user data to 32 KiB.
const MAX_USER_DATA_LENGTH = 32 * 1024;

export const createServerInput = z
  .object({
    name: serverNameSchema,
    location: z.enum(LOCATION_CODES).describe("Location code, e.g. fsn1."),
    serverType: z
      .string()
      .trim()
      .toLowerCase()
      .min(1)
      .max(40)
      .describe("Server type name, e.g. cx23."),
    image: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .describe(
        "System image name, e.g. ubuntu-24.04. Leave it out when snapshotId is set.",
      ),
    snapshotId: z
      .uuid()
      .optional()
      .describe(
        "Dokkr ID of a workspace snapshot to boot from instead of a system image.",
      ),
    sshKeyIds: z
      .array(z.uuid())
      .min(1, "Add at least one SSH key. Dokkr never creates root passwords.")
      .max(20)
      .describe("Dokkr IDs of the workspace's SSH keys. At least one."),
    publicIpv4: z.boolean().default(true),
    publicIpv6: z.boolean().default(true),
    backups: z
      .boolean()
      .default(false)
      .describe("Daily backups. They add a percentage to the server price."),
    networkId: z.uuid().optional().describe("Dokkr ID of a private network."),
    firewallIds: z
      .array(z.uuid())
      .max(
        MAX_TENANT_FIREWALLS_PER_SERVER,
        `Pick at most ${MAX_TENANT_FIREWALLS_PER_SERVER} firewalls.`,
      )
      .optional()
      .describe(
        `Dokkr IDs of firewalls, at most ${MAX_TENANT_FIREWALLS_PER_SERVER}. Leave it out or empty to apply the workspace's "default" firewall (SSH and ping open). Dokkr creates that firewall once.`,
      ),
    placementGroupId: z
      .uuid()
      .optional()
      .describe("Dokkr ID of a spread placement group."),
    volumeIds: z
      .array(z.uuid())
      .max(16)
      .optional()
      .describe("Dokkr IDs of unattached volumes in the same location."),
    userData: z
      .string()
      .max(MAX_USER_DATA_LENGTH, "User data is limited to 32 KiB.")
      .optional()
      .describe(
        "Cloud-init user data. Dokkr stores it with the plan, so never put secrets in it.",
      ),
    appServer: z
      .boolean()
      .default(false)
      .describe(
        'Set the server up for apps: Docker, Caddy with automatic HTTPS, and the Dokkr agent that builds and deploys apps from GitHub, GitLab or CI. Opens HTTP and HTTPS through the "web" firewall. Needs an Ubuntu image on an x86 server type. Turn it on whenever the user wants to run apps on the server.',
      ),
  })
  .refine(
    (input) => (input.image === undefined) !== (input.snapshotId === undefined),
    {
      message: "Pick a system image or a snapshot to boot from.",
      path: ["image"],
    },
  )
  .refine(
    (input) =>
      !input.appServer ||
      (input.image?.startsWith("ubuntu-") === true &&
        input.userData === undefined),
    {
      message:
        "An app server needs an Ubuntu image and sets up its own user data.",
      path: ["appServer"],
    },
  );

export const SERVER_POWER_COMMANDS = [
  "poweron",
  "shutdown",
  "reboot",
  "reset",
  "poweroff",
] as const;

export type PowerCommand = (typeof SERVER_POWER_COMMANDS)[number];

// Hard power-off and reset cut the power, so unsaved data can be lost.
export const DESTRUCTIVE_POWER_COMMANDS: readonly PowerCommand[] = [
  "poweroff",
  "reset",
];

export const POWER_COMMAND_LABELS: Record<PowerCommand, string> = {
  poweron: "Power on",
  shutdown: "Shut down",
  reboot: "Reboot",
  reset: "Reset",
  poweroff: "Power off",
};

export const powerServerInput = z.object({
  id: serverId,
  command: z
    .enum(SERVER_POWER_COMMANDS)
    .describe(
      "poweron starts the server. shutdown asks the OS to stop. reboot asks the OS to restart. reset and poweroff cut the power at once.",
    ),
});

export const rebuildServerInput = z.object({
  id: serverId,
  image: z.string().trim().min(1).max(100).describe("System image name."),
});

export const resizeServerInput = z.object({
  id: serverId,
  serverType: z.string().trim().toLowerCase().min(1).max(40),
  upgradeDisk: z
    .boolean()
    .default(false)
    .describe(
      "Grow the disk to the new type's size. Then the server can never move to a smaller type.",
    ),
});

export const renameServerInput = z.object({
  id: serverId,
  name: serverNameSchema,
});

export const serverIdInput = z.object({ id: serverId });

// A server the person runs at any provider. Dokkr has no cloud API for it.
export const addOwnServerInput = z.object({
  name: serverNameSchema,
  ipv4: z.ipv4("Enter the server's public IPv4 address."),
});

// Own servers carry this server type. Dokkr has no cloud API behind them.
export const OWN_SERVER_TYPE = "own";

export function isOwnServer(
  server: { serverType: string } | { serverType: { name: string } },
) {
  const type =
    typeof server.serverType === "string"
      ? server.serverType
      : server.serverType.name;
  return type === OWN_SERVER_TYPE;
}

export const SERVER_OPERATIONS = [
  "server.create",
  "server.power",
  "server.rebuild",
  "server.resize",
  "server.rename",
  "server.enable_backups",
  "server.disable_backups",
  "server.delete",
  "server.add_own",
] as const;

export const planServerInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("server.create"), input: createServerInput }),
  z.object({ operation: z.literal("server.power"), input: powerServerInput }),
  z.object({
    operation: z.literal("server.rebuild"),
    input: rebuildServerInput,
  }),
  z.object({ operation: z.literal("server.resize"), input: resizeServerInput }),
  z.object({ operation: z.literal("server.rename"), input: renameServerInput }),
  z.object({
    operation: z.literal("server.enable_backups"),
    input: serverIdInput,
  }),
  z.object({
    operation: z.literal("server.disable_backups"),
    input: serverIdInput,
  }),
  z.object({ operation: z.literal("server.delete"), input: serverIdInput }),
  z.object({
    operation: z.literal("server.add_own"),
    input: addOwnServerInput,
  }),
]);

export type PlanServerInput = z.input<typeof planServerInput>;

export const METRIC_WINDOWS = {
  "1h": { label: "1 hour", ms: 3_600_000, stepSeconds: 30 },
  "24h": { label: "24 hours", ms: 86_400_000, stepSeconds: 600 },
  "7d": { label: "7 days", ms: 604_800_000, stepSeconds: 3600 },
} as const;

export type MetricWindow = keyof typeof METRIC_WINDOWS;

// The window the server page shows first. Its loader fetches it.
export const DEFAULT_METRIC_WINDOW: MetricWindow = "1h";

export const METRIC_WINDOW_KEYS = Object.keys(METRIC_WINDOWS) as [
  MetricWindow,
  ...MetricWindow[],
];

export const deployMarksInput = z.object({
  id: serverId,
  window: z.enum(METRIC_WINDOW_KEYS).default("1h"),
});

export const serverMetricsInput = z.object({
  id: serverId,
  type: z.enum(["cpu", "disk", "network"]),
  window: z.enum(METRIC_WINDOW_KEYS).default("1h"),
});

// Seconds between live metric points. Hetzner allows 3600 requests per hour per project.
export const LIVE_METRICS_INTERVAL_MS = 10_000;

// Hetzner reports more states than the status dot shows.
export function serverDotStatus(status: string): ResourceStatus {
  switch (status) {
    case "running":
      return "running";
    case "off":
      return "off";
    case "initializing":
    case "starting":
    case "rebuilding":
    case "migrating":
      return "starting";
    case "stopping":
    case "deleting":
      return "stopping";
    default:
      return "error";
  }
}

export const SERVER_STATUS_LABELS: Record<string, string> = {
  running: "Running",
  off: "Off",
  initializing: "Initializing",
  starting: "Starting",
  stopping: "Stopping",
  rebuilding: "Rebuilding",
  migrating: "Migrating",
  deleting: "Deleting",
  unknown: "Unknown",
};

export type ServerTypeGroup = "shared" | "regular" | "dedicated" | "arm";

export const SERVER_TYPE_GROUPS: Record<
  ServerTypeGroup,
  { label: string; description: string }
> = {
  shared: {
    label: "Shared vCPU",
    description: "Cost-optimized Intel or AMD. Best price per core.",
  },
  regular: {
    label: "Shared vCPU, regular",
    description: "AMD with steady performance for most workloads.",
  },
  dedicated: {
    label: "Dedicated vCPU",
    description: "Cores reserved for you. For sustained CPU load.",
  },
  arm: {
    label: "Arm64",
    description: "Ampere Altra. Needs Arm builds of your software.",
  },
};
