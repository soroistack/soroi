import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { toAction } from "~/providers/hetzner/actions";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawPrimaryIp = CloudResponse<"/primary_ips">["primary_ips"][number];

export interface PrimaryIp {
  id: number;
  name: string;
  type: RawPrimaryIp["type"];
  ip: string;
  location: string;
  assignee: { type: "server"; id: number } | null;
  autoDelete: boolean;
  blocked: boolean;
  dnsPtr: { ip: string; dnsPtr: string }[];
  labels: Record<string, string>;
  protection: { delete: boolean };
  createdAt: string;
}

export function toPrimaryIp(raw: RawPrimaryIp): PrimaryIp {
  return {
    id: raw.id,
    name: raw.name,
    type: raw.type,
    ip: raw.ip,
    location: raw.location.name,
    assignee:
      raw.assignee_type === "server" && raw.assignee_id !== null
        ? { type: "server", id: raw.assignee_id }
        : null,
    autoDelete: raw.auto_delete,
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

export function listPrimaryIps(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/primary_ips", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.primary_ips.map(toPrimaryIp),
  );
}

export function getPrimaryIp(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/primary_ips/{id}", { path: { id } });
    return toPrimaryIp(body.primary_ip);
  });
}

export interface CreatePrimaryIpInput {
  name: string;
  type: PrimaryIp["type"];
  location: string;
  autoDelete: boolean;
  labels?: Record<string, string>;
}

// Creates an unassigned primary IP. Assign it to a server with assignPrimaryIp.
export async function createPrimaryIp(
  client: CloudClient,
  input: CreatePrimaryIpInput,
) {
  const body = await client.post("/primary_ips", {
    body: {
      name: input.name,
      type: input.type,
      location: input.location,
      assignee_type: "server",
      auto_delete: input.autoDelete,
      labels: input.labels,
    },
  });
  return toPrimaryIp(body.primary_ip);
}

export async function updatePrimaryIp(
  client: CloudClient,
  id: number,
  changes: {
    name?: string;
    autoDelete?: boolean;
    labels?: Record<string, string>;
  },
) {
  const body = await client.put("/primary_ips/{id}", {
    path: { id },
    body: {
      name: changes.name,
      auto_delete: changes.autoDelete,
      labels: changes.labels,
    },
  });
  return toPrimaryIp(body.primary_ip);
}

export async function deletePrimaryIp(client: CloudClient, id: number) {
  await client.delete("/primary_ips/{id}", { path: { id } });
}

// Hetzner allows this only while the server is powered off.
export async function assignPrimaryIp(
  client: CloudClient,
  id: number,
  serverId: number,
) {
  const body = await client.post("/primary_ips/{id}/actions/assign", {
    path: { id },
    body: { assignee_type: "server", assignee_id: serverId },
  });
  return toAction(body.action);
}

export async function unassignPrimaryIp(client: CloudClient, id: number) {
  const body = await client.post("/primary_ips/{id}/actions/unassign", {
    path: { id },
  });
  return toAction(body.action);
}

// A null dnsPtr resets the reverse DNS entry to the Hetzner default.
export async function changePrimaryIpDnsPtr(
  client: CloudClient,
  id: number,
  input: { ip: string; dnsPtr: string | null },
) {
  const body = await client.post("/primary_ips/{id}/actions/change_dns_ptr", {
    path: { id },
    body: { ip: input.ip, dns_ptr: input.dnsPtr },
  });
  return toAction(body.action);
}
