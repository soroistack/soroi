import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import {
  getResource,
  listResources,
} from "~/features/cloud-resources/server/service";

type FirewallRow = CloudResourceRow<"firewall">;
type ServerRow = CloudResourceRow<"server">;

// Hetzner server IDs the firewall applies to, directly or through a label selector.
export function appliedServerIds(firewall: FirewallRow) {
  return new Set(
    firewall.data.appliedTo.flatMap((target) =>
      target.type === "server" ? [target.serverId] : target.serverIds,
    ),
  );
}

// Workspace servers the firewall applies to. Servers of other workspaces never show.
export function appliedServers(firewall: FirewallRow, servers: ServerRow[]) {
  const ids = appliedServerIds(firewall);
  return servers.filter(
    (server) =>
      server.hetznerProjectId === firewall.hetznerProjectId &&
      ids.has(Number(server.hetznerId)),
  );
}

function toRules(firewall: FirewallRow) {
  return firewall.data.rules.map((rule) => ({
    direction: rule.direction,
    protocol: rule.protocol,
    port: rule.port,
    ips: rule.direction === "in" ? rule.sourceIps : rule.destinationIps,
    description: rule.description,
  }));
}

function serverSummary(server: ServerRow) {
  return {
    id: server.id,
    name: server.name,
    status: server.data.status,
    location: server.data.location,
    firewallCount: server.data.firewallIds.length,
  };
}

function toSummary(firewall: FirewallRow, servers: ServerRow[]) {
  return {
    id: firewall.id,
    name: firewall.name,
    rules: toRules(firewall),
    servers: appliedServers(firewall, servers).map(serverSummary),
    createdAt: firewall.createdAt,
  };
}

// Only the workspace's own firewalls. The Orbit system egress firewall has no workspace and never shows.
export async function listFirewalls(db: DbOrTx, workspaceId: string) {
  const [firewalls, servers] = await Promise.all([
    listResources(db, workspaceId, "firewall"),
    listResources(db, workspaceId, "server"),
  ]);
  return firewalls.map((firewall) => toSummary(firewall, servers));
}

export async function getFirewallDetail(
  db: DbOrTx,
  workspaceId: string,
  firewallId: string,
) {
  const firewall = await getResource(db, workspaceId, "firewall", firewallId);
  if (!firewall) return null;
  const servers = await listResources(db, workspaceId, "server");
  const summary = toSummary(firewall, servers);
  const applied = new Set(summary.servers.map((server) => server.id));
  return {
    ...summary,
    candidates: servers
      .filter(
        (server) =>
          server.hetznerProjectId === firewall.hetznerProjectId &&
          !applied.has(server.id),
      )
      .map(serverSummary),
  };
}
