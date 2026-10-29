import type { Action } from "~/providers/hetzner/actions";
import type {
  CloudClient,
  CloudRequestBody,
  CloudResponse,
} from "~/providers/hetzner/client";
import { toAction } from "~/providers/hetzner/actions";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawServer = CloudResponse<"/servers">["servers"][number];

export type ServerStatus = RawServer["status"];

export interface Server {
  id: number;
  name: string;
  status: ServerStatus;
  createdAt: string;
  location: string;
  serverType: {
    name: string;
    cores: number;
    memoryGb: number;
    diskGb: number;
    architecture: RawServer["server_type"]["architecture"];
  };
  image: { id: number; name: string | null; osFlavor: string } | null;
  ipv4: string | null;
  ipv6: string | null;
  // The primary IPs Hetzner created or assigned for the public addresses.
  primaryIpv4Id: number | null;
  primaryIpv6Id: number | null;
  placementGroupId: number | null;
  privateNetworks: { networkId: number; ip: string }[];
  firewallIds: number[];
  volumeIds: number[];
  labels: Record<string, string>;
  locked: boolean;
  rescueEnabled: boolean;
  backupWindow: string | null;
  protection: { delete: boolean; rebuild: boolean };
  primaryDiskGb: number;
  traffic: {
    includedBytes: number | null;
    outgoingBytes: number | null;
    ingoingBytes: number | null;
  };
}

export interface CreateServerInput {
  name: string;
  serverType: string;
  image: string;
  location: string;
  sshKeys?: string[];
  userData?: string;
  labels?: Record<string, string>;
  networkIds?: number[];
  firewallIds?: number[];
  volumeIds?: number[];
  placementGroupId?: number;
  startAfterCreate?: boolean;
  publicNet?: { enableIpv4: boolean; enableIpv6: boolean };
}

export interface CreatedServer {
  server: Server;
  action: Action;
  nextActions: Action[];
  // Set only when no SSH key is given. Show it once and never store it.
  rootPassword: string | null;
}

export const SERVER_POWER_COMMANDS = [
  "poweron",
  "poweroff",
  "shutdown",
  "reboot",
  "reset",
] as const;

export type ServerPowerCommand = (typeof SERVER_POWER_COMMANDS)[number];

export type MetricType = "cpu" | "disk" | "network";

export interface ServerMetrics {
  start: string;
  end: string;
  stepSeconds: number;
  // Keys are Hetzner series names such as "cpu" or "network.0.bandwidth.in".
  series: Record<string, { time: number; value: number }[]>;
}

export function toServer(raw: RawServer): Server {
  return {
    id: raw.id,
    name: raw.name,
    status: raw.status,
    createdAt: raw.created,
    location: raw.location.name,
    serverType: {
      name: raw.server_type.name,
      cores: raw.server_type.cores,
      memoryGb: raw.server_type.memory,
      diskGb: raw.server_type.disk,
      architecture: raw.server_type.architecture,
    },
    image: raw.image
      ? {
          id: raw.image.id,
          name: raw.image.name,
          osFlavor: raw.image.os_flavor,
        }
      : null,
    ipv4: raw.public_net.ipv4?.ip ?? null,
    ipv6: raw.public_net.ipv6?.ip ?? null,
    primaryIpv4Id: raw.public_net.ipv4?.id ?? null,
    primaryIpv6Id: raw.public_net.ipv6?.id ?? null,
    placementGroupId: raw.placement_group?.id ?? null,
    privateNetworks: raw.private_net.flatMap((net) =>
      net.network !== undefined && net.ip !== undefined
        ? [{ networkId: net.network, ip: net.ip }]
        : [],
    ),
    firewallIds: (raw.public_net.firewalls ?? []).flatMap((firewall) =>
      firewall.id === undefined ? [] : [firewall.id],
    ),
    volumeIds: raw.volumes ?? [],
    labels: raw.labels,
    locked: raw.locked,
    rescueEnabled: raw.rescue_enabled,
    backupWindow: raw.backup_window,
    protection: raw.protection,
    primaryDiskGb: raw.primary_disk_size,
    traffic: {
      includedBytes: raw.included_traffic,
      outgoingBytes: raw.outgoing_traffic,
      ingoingBytes: raw.ingoing_traffic,
    },
  };
}

export function listServers(
  client: CloudClient,
  filter: { labelSelector?: string; name?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/servers", {
        query: {
          ...page,
          label_selector: filter.labelSelector,
          name: filter.name,
        },
      }),
    (body) => body.servers.map(toServer),
  );
}

export function getServer(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/servers/{id}", { path: { id } });
    return body.server ? toServer(body.server) : null;
  });
}

export async function createServer(
  client: CloudClient,
  input: CreateServerInput,
): Promise<CreatedServer> {
  const body: CloudRequestBody<"/servers"> = {
    name: input.name,
    server_type: input.serverType,
    image: input.image,
    location: input.location,
    ssh_keys: input.sshKeys,
    user_data: input.userData,
    labels: input.labels,
    networks: input.networkIds,
    firewalls: input.firewallIds?.map((firewall) => ({ firewall })),
    volumes: input.volumeIds,
    placement_group: input.placementGroupId,
    start_after_create: input.startAfterCreate,
    public_net: input.publicNet && {
      enable_ipv4: input.publicNet.enableIpv4,
      enable_ipv6: input.publicNet.enableIpv6,
    },
  };
  const result = await client.post("/servers", { body });
  return {
    server: toServer(result.server),
    action: toAction(result.action),
    nextActions: result.next_actions.map(toAction),
    rootPassword: result.root_password,
  };
}

export async function updateServer(
  client: CloudClient,
  id: number,
  changes: { name?: string; labels?: Record<string, string> },
) {
  const body = await client.put("/servers/{id}", {
    path: { id },
    body: changes,
  });
  if (!body.server) throw new Error(`Hetzner returned no server for ${id}`);
  return toServer(body.server);
}

// Returns null when Hetzner deletes the server without an action.
export async function deleteServer(client: CloudClient, id: number) {
  const body = await client.delete("/servers/{id}", { path: { id } });
  return body.action ? toAction(body.action) : null;
}

export async function runServerPowerCommand(
  client: CloudClient,
  id: number,
  command: ServerPowerCommand,
) {
  const body = await client.post(`/servers/{id}/actions/${command}`, {
    path: { id },
  });
  return toAction(body.action);
}

export async function rebuildServer(
  client: CloudClient,
  id: number,
  input: { image: string; userData?: string },
) {
  const body = await client.post("/servers/{id}/actions/rebuild", {
    path: { id },
    body: { image: input.image, user_data: input.userData },
  });
  if (!body.action) throw new Error(`Hetzner returned no action for ${id}`);
  return {
    action: toAction(body.action),
    rootPassword: body.root_password ?? null,
  };
}

export async function changeServerType(
  client: CloudClient,
  id: number,
  input: { serverType: string; upgradeDisk: boolean },
) {
  const body = await client.post("/servers/{id}/actions/change_type", {
    path: { id },
    body: { server_type: input.serverType, upgrade_disk: input.upgradeDisk },
  });
  return toAction(body.action);
}

// Backups cost a percentage of the server price. Disabling them deletes every existing backup.
export async function setServerBackups(
  client: CloudClient,
  id: number,
  enabled: boolean,
) {
  const body = enabled
    ? await client.post("/servers/{id}/actions/enable_backup", {
        path: { id },
      })
    : await client.post("/servers/{id}/actions/disable_backup", {
        path: { id },
      });
  return toAction(body.action);
}

// Hetzner keeps metrics for 30 days and returns at most about 500 points. CPU is per vCPU (100 = one core).
export async function getServerMetrics(
  client: CloudClient,
  id: number,
  input: { types: MetricType[]; start: Date; end: Date; stepSeconds?: number },
): Promise<ServerMetrics> {
  const body = await client.get("/servers/{id}/metrics", {
    path: { id },
    query: {
      type: input.types,
      start: input.start.toISOString(),
      end: input.end.toISOString(),
      step:
        input.stepSeconds === undefined ? undefined : String(input.stepSeconds),
    },
  });
  const series: ServerMetrics["series"] = {};
  for (const [name, entry] of Object.entries(body.metrics.time_series)) {
    series[name] = entry.values.map(([time, value]) => ({
      time: time * 1000,
      value: Number(value),
    }));
  }
  return {
    start: body.metrics.start,
    end: body.metrics.end,
    stepSeconds: body.metrics.step,
    series,
  };
}
