import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawLoadBalancer =
  CloudResponse<"/load_balancers">["load_balancers"][number];

export interface LoadBalancer {
  id: number;
  name: string;
  type: string;
  location: string;
  ipv4: string | null;
  ipv6: string | null;
  publicInterfaceEnabled: boolean;
  privateNetworks: { networkId: number; ip: string }[];
  algorithm: RawLoadBalancer["algorithm"]["type"];
  services: {
    protocol: RawLoadBalancer["services"][number]["protocol"];
    listenPort: number;
    destinationPort: number;
  }[];
  targets: (
    | { type: "server"; serverId: number }
    | { type: "label_selector"; selector: string }
    | { type: "ip"; ip: string }
  )[];
  labels: Record<string, string>;
  protection: { delete: boolean };
  createdAt: string;
}

export function toLoadBalancer(raw: RawLoadBalancer): LoadBalancer {
  return {
    id: raw.id,
    name: raw.name,
    type: raw.load_balancer_type.name,
    location: raw.location.name,
    ipv4: raw.public_net.ipv4.ip,
    ipv6: raw.public_net.ipv6.ip,
    publicInterfaceEnabled: raw.public_net.enabled,
    privateNetworks: raw.private_net.map((net) => ({
      networkId: net.network,
      ip: net.ip,
    })),
    algorithm: raw.algorithm.type,
    services: raw.services.map((service) => ({
      protocol: service.protocol,
      listenPort: service.listen_port,
      destinationPort: service.destination_port,
    })),
    targets: raw.targets.flatMap((target): LoadBalancer["targets"] => {
      if ("server" in target) {
        return [{ type: "server", serverId: target.server.id }];
      }
      if ("label_selector" in target) {
        return [
          { type: "label_selector", selector: target.label_selector.selector },
        ];
      }
      if ("ip" in target) return [{ type: "ip", ip: target.ip.ip }];
      return [];
    }),
    labels: raw.labels,
    protection: raw.protection,
    createdAt: raw.created,
  };
}

export function listLoadBalancers(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/load_balancers", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.load_balancers.map(toLoadBalancer),
  );
}

export function getLoadBalancer(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/load_balancers/{id}", { path: { id } });
    return toLoadBalancer(body.load_balancer);
  });
}
