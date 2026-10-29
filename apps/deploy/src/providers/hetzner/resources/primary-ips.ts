import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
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
