import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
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
