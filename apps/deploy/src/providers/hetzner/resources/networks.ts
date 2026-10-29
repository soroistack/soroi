import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { toAction } from "~/providers/hetzner/actions";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawNetwork = CloudResponse<"/networks">["networks"][number];

export interface Network {
  id: number;
  name: string;
  ipRange: string;
  subnets: {
    type: RawNetwork["subnets"][number]["type"];
    ipRange: string | null;
    networkZone: string;
    gateway: string;
  }[];
  routes: { destination: string; gateway: string }[];
  serverIds: number[];
  loadBalancerIds: number[];
  labels: Record<string, string>;
  protection: { delete: boolean };
  createdAt: string;
}

export function toNetwork(raw: RawNetwork): Network {
  return {
    id: raw.id,
    name: raw.name,
    ipRange: raw.ip_range,
    subnets: raw.subnets.map((subnet) => ({
      type: subnet.type,
      ipRange: subnet.ip_range ?? null,
      networkZone: subnet.network_zone,
      gateway: subnet.gateway,
    })),
    routes: raw.routes.map(({ destination, gateway }) => ({
      destination,
      gateway,
    })),
    serverIds: raw.servers,
    loadBalancerIds: raw.load_balancers ?? [],
    labels: raw.labels,
    protection: raw.protection,
    createdAt: raw.created,
  };
}

export function listNetworks(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/networks", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.networks.map(toNetwork),
  );
}

export function getNetwork(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/networks/{id}", { path: { id } });
    return body.network ? toNetwork(body.network) : null;
  });
}

export interface CreateNetworkInput {
  name: string;
  ipRange: string;
  labels?: Record<string, string>;
  subnets?: { ipRange?: string; networkZone: string }[];
}

// Orbit creates only cloud subnets. vSwitch subnets need Robot, which is out of scope.
export async function createNetwork(
  client: CloudClient,
  input: CreateNetworkInput,
) {
  const body = await client.post("/networks", {
    body: {
      name: input.name,
      ip_range: input.ipRange,
      labels: input.labels,
      subnets: input.subnets?.map((subnet) => ({
        type: "cloud" as const,
        ip_range: subnet.ipRange,
        network_zone: subnet.networkZone,
      })),
    },
  });
  if (!body.network) throw new Error("Hetzner returned no network.");
  return toNetwork(body.network);
}

export async function updateNetwork(
  client: CloudClient,
  id: number,
  changes: { name?: string; labels?: Record<string, string> },
) {
  const body = await client.put("/networks/{id}", {
    path: { id },
    body: changes,
  });
  if (!body.network) throw new Error("Hetzner returned no network.");
  return toNetwork(body.network);
}

export async function deleteNetwork(client: CloudClient, id: number) {
  await client.delete("/networks/{id}", { path: { id } });
}

export async function addNetworkSubnet(
  client: CloudClient,
  id: number,
  subnet: { ipRange: string; networkZone: string },
) {
  const body = await client.post("/networks/{id}/actions/add_subnet", {
    path: { id },
    body: {
      type: "cloud",
      ip_range: subnet.ipRange,
      network_zone: subnet.networkZone,
    },
  });
  return toAction(body.action);
}

export async function deleteNetworkSubnet(
  client: CloudClient,
  id: number,
  ipRange: string,
) {
  const body = await client.post("/networks/{id}/actions/delete_subnet", {
    path: { id },
    body: { ip_range: ipRange },
  });
  return toAction(body.action);
}

// Hetzner picks a free IP from a subnet in the server's network zone when ip is not given.
export async function attachServerToNetwork(
  client: CloudClient,
  serverId: number,
  input: { networkId: number; ip?: string },
) {
  const body = await client.post("/servers/{id}/actions/attach_to_network", {
    path: { id: serverId },
    body: { network: input.networkId, ip: input.ip },
  });
  return toAction(body.action);
}

export async function detachServerFromNetwork(
  client: CloudClient,
  serverId: number,
  networkId: number,
) {
  const body = await client.post("/servers/{id}/actions/detach_from_network", {
    path: { id: serverId },
    body: { network: networkId },
  });
  return toAction(body.action);
}
