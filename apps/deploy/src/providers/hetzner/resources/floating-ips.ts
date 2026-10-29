import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { toAction } from "~/providers/hetzner/actions";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawFloatingIp = CloudResponse<"/floating_ips">["floating_ips"][number];

export interface FloatingIp {
  id: number;
  name: string;
  description: string | null;
  type: RawFloatingIp["type"];
  ip: string;
  homeLocation: string;
  serverId: number | null;
  blocked: boolean;
  dnsPtr: { ip: string; dnsPtr: string }[];
  labels: Record<string, string>;
  protection: { delete: boolean };
  createdAt: string;
}

export function toFloatingIp(raw: RawFloatingIp): FloatingIp {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description,
    type: raw.type,
    ip: raw.ip,
    homeLocation: raw.home_location.name,
    serverId: raw.server,
    blocked: raw.blocked,
    dnsPtr: raw.dns_ptr.map((entry) => ({
      ip: entry.ip,
      dnsPtr: entry.dns_ptr,
    })),
    labels: raw.labels,
    protection: raw.protection,
    createdAt: raw.created,
  };
}

export function listFloatingIps(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/floating_ips", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.floating_ips.map(toFloatingIp),
  );
}

export function getFloatingIp(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/floating_ips/{id}", { path: { id } });
    return toFloatingIp(body.floating_ip);
  });
}

export interface CreateFloatingIpInput {
  name: string;
  type: FloatingIp["type"];
  homeLocation: string;
  description?: string;
  labels?: Record<string, string>;
}

export async function createFloatingIp(
  client: CloudClient,
  input: CreateFloatingIpInput,
) {
  const body = await client.post("/floating_ips", {
    body: {
      name: input.name,
      type: input.type,
      home_location: input.homeLocation,
      description: input.description,
      labels: input.labels,
    },
  });
  return toFloatingIp(body.floating_ip);
}

export async function updateFloatingIp(
  client: CloudClient,
  id: number,
  changes: {
    name?: string;
    description?: string;
    labels?: Record<string, string>;
  },
) {
  const body = await client.put("/floating_ips/{id}", {
    path: { id },
    body: changes,
  });
  return toFloatingIp(body.floating_ip);
}

export async function deleteFloatingIp(client: CloudClient, id: number) {
  await client.delete("/floating_ips/{id}", { path: { id } });
}

export async function assignFloatingIp(
  client: CloudClient,
  id: number,
  serverId: number,
) {
  const body = await client.post("/floating_ips/{id}/actions/assign", {
    path: { id },
    body: { server: serverId },
  });
  return toAction(body.action);
}

export async function unassignFloatingIp(client: CloudClient, id: number) {
  const body = await client.post("/floating_ips/{id}/actions/unassign", {
    path: { id },
  });
  return toAction(body.action);
}

// A null dnsPtr resets the reverse DNS entry to the Hetzner default.
export async function changeFloatingIpDnsPtr(
  client: CloudClient,
  id: number,
  input: { ip: string; dnsPtr: string | null },
) {
  const body = await client.post("/floating_ips/{id}/actions/change_dns_ptr", {
    path: { id },
    body: { ip: input.ip, dns_ptr: input.dnsPtr },
  });
  return toAction(body.action);
}
