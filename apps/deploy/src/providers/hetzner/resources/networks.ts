import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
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
