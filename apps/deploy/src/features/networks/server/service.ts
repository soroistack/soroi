import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import {
  getResource,
  listResources,
} from "~/features/cloud-resources/server/service";
import { rangeHasIp, toRange } from "~/features/networks/ip-ranges";
import { networkZoneOf } from "~/features/networks/networks";

// DNS and load balancers still import these from here. New code imports them from cloud-resources.
export {
  callHetzner,
  explainHetznerError,
  finishActions,
  getOwnedServer,
  refreshServer,
} from "~/features/cloud-resources/server/service";
export type { NetworkingDeps } from "~/features/cloud-resources/server/service";

type NetworkRow = CloudResourceRow<"network">;
type ServerRow = CloudResourceRow<"server">;

// Servers of the workspace attached to the network, with their private IP. Read from the server mirror.
export function attachedServers(network: NetworkRow, servers: ServerRow[]) {
  const hetznerId = Number(network.hetznerId);
  return servers.flatMap((server) => {
    if (server.hetznerProjectId !== network.hetznerProjectId) return [];
    const link = server.data.privateNetworks.find(
      (net) => net.networkId === hetznerId,
    );
    return link ? [{ server, privateIp: link.ip }] : [];
  });
}

function toSummary(network: NetworkRow, servers: ServerRow[]) {
  const attached = attachedServers(network, servers);
  const subnets = network.data.subnets.map((subnet) => {
    const range = subnet.ipRange ? toRange(subnet.ipRange) : null;
    return {
      ipRange: subnet.ipRange,
      networkZone: subnet.networkZone,
      gateway: subnet.gateway,
      type: subnet.type,
      serverIds: attached
        .filter((entry) => range !== null && rangeHasIp(range, entry.privateIp))
        .map((entry) => entry.server.id),
    };
  });
  return {
    id: network.id,
    name: network.name,
    ipRange: network.data.ipRange,
    zones: [...new Set(subnets.map((subnet) => subnet.networkZone))],
    subnets,
    servers: attached.map(({ server, privateIp }) => ({
      id: server.id,
      name: server.name,
      status: server.data.status,
      location: server.data.location,
      privateIp,
    })),
    createdAt: network.createdAt,
  };
}

export async function listNetworks(db: DbOrTx, workspaceId: string) {
  const [networks, servers] = await Promise.all([
    listResources(db, workspaceId, "network"),
    listResources(db, workspaceId, "server"),
  ]);
  return networks.map((network) => toSummary(network, servers));
}

// One network with its subnets, attached servers, and the servers that could join it.
export async function getNetworkDetail(
  db: DbOrTx,
  workspaceId: string,
  networkId: string,
) {
  const network = await getResource(db, workspaceId, "network", networkId);
  if (!network) return null;
  const servers = await listResources(db, workspaceId, "server");
  const summary = toSummary(network, servers);
  const zones = new Set(summary.zones);
  const attachedIds = new Set(summary.servers.map((server) => server.id));
  return {
    ...summary,
    candidates: servers
      .filter(
        (server) =>
          server.hetznerProjectId === network.hetznerProjectId &&
          !attachedIds.has(server.id),
      )
      .map((server) => {
        const zone = networkZoneOf(server.data.location);
        return {
          id: server.id,
          name: server.name,
          location: server.data.location,
          networkZone: zone,
          // Hetzner needs a subnet in the server's network zone.
          canAttach: zone !== null && zones.has(zone),
        };
      }),
  };
}
