import type {
  CloudResourceRow,
  WorkspaceCloud,
} from "~/features/cloud-resources/server/service";
import type { FirewallRuleInput } from "~/features/firewalls/firewalls";
import type { DbOrTx } from "~/platform/db";
import {
  getResource,
  listResources,
  recordResource,
  withoutManaged,
} from "~/features/cloud-resources/server/service";
import {
  DEFAULT_FIREWALL_NAME,
  DEFAULT_FIREWALL_RULES,
  WEB_FIREWALL_NAME,
  WEB_FIREWALL_RULES,
} from "~/features/firewalls/firewalls";
import { toProviderRules } from "~/features/firewalls/server/provider-rules";
import { hasHetznerCode } from "~/providers/hetzner/errors";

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

// Only the workspace's own firewalls. The Dokkr system egress firewall has no workspace and never shows.
export async function listFirewalls(db: DbOrTx, workspaceId: string) {
  const [firewalls, servers] = await Promise.all([
    listResources(db, workspaceId, "firewall").then(withoutManaged),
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

// The workspace's "default" firewall, or null before the first server without a firewall.
export async function findDefaultFirewall(db: DbOrTx, workspaceId: string) {
  const firewalls = await listResources(db, workspaceId, "firewall");
  return (
    firewalls.find((firewall) => firewall.name === DEFAULT_FIREWALL_NAME) ??
    null
  );
}

// True while the firewall still has exactly the rules Dokkr created it with.
export function hasDefaultRules(firewall: FirewallRow) {
  const expected = toProviderRules(DEFAULT_FIREWALL_RULES);
  const actual = firewall.data.rules;
  return (
    actual.length === expected.length &&
    expected.every((rule) =>
      actual.some(
        (other) =>
          other.direction === rule.direction &&
          other.protocol === rule.protocol &&
          (other.port ?? null) === rule.port &&
          [...other.sourceIps].sort().join() ===
            [...rule.sourceIps].sort().join(),
      ),
    )
  );
}

type FirewallCloud = Pick<
  WorkspaceCloud,
  "projectId" | "provider" | "labels" | "toHetznerName"
>;

// Servers launched without a firewall get this one. Dokkr creates it once per workspace and
// records it as the workspace's own firewall, so the person can change or delete it.
export function ensureDefaultFirewall(
  db: DbOrTx,
  workspaceId: string,
  cloud: FirewallCloud,
): Promise<FirewallRow> {
  return ensureNamedFirewall(db, workspaceId, cloud, {
    name: DEFAULT_FIREWALL_NAME,
    rules: DEFAULT_FIREWALL_RULES,
  });
}

// The workspace's "web" firewall (HTTP and HTTPS in), or null before the first app server.
export async function findWebFirewall(db: DbOrTx, workspaceId: string) {
  const firewalls = await listResources(db, workspaceId, "firewall");
  return (
    firewalls.find((firewall) => firewall.name === WEB_FIREWALL_NAME) ?? null
  );
}

// App servers get it next to their other firewalls. Made once per workspace, like "default".
export function ensureWebFirewall(
  db: DbOrTx,
  workspaceId: string,
  cloud: FirewallCloud,
): Promise<FirewallRow> {
  return ensureNamedFirewall(db, workspaceId, cloud, {
    name: WEB_FIREWALL_NAME,
    rules: WEB_FIREWALL_RULES,
  });
}

async function ensureNamedFirewall(
  db: DbOrTx,
  workspaceId: string,
  cloud: FirewallCloud,
  wanted: { name: string; rules: FirewallRuleInput[] },
): Promise<FirewallRow> {
  const all = await listResources(db, workspaceId, "firewall");
  const existing = all.find((firewall) => firewall.name === wanted.name);
  if (existing) return existing;
  const hetznerName = cloud.toHetznerName(wanted.name);
  let firewall;
  try {
    firewall = await cloud.provider.createFirewall({
      name: hetznerName,
      labels: cloud.labels,
      rules: toProviderRules(wanted.rules),
    });
  } catch (error) {
    // A parallel launch created it first. Hetzner names are unique per project.
    if (!hasHetznerCode(error, "uniqueness_error")) throw error;
    const found = await cloud.provider.listFirewalls({
      labelSelector: Object.entries(cloud.labels)
        .map(([key, value]) => `${key}=${value}`)
        .join(","),
    });
    firewall = found.find((item) => item.name === hetznerName);
    if (!firewall) {
      throw new Error(
        `Firewall ${hetznerName} exists in project ${cloud.projectId} without the workspace labels.`,
        { cause: error },
      );
    }
  }
  return recordResource(db, {
    workspaceId,
    projectId: cloud.projectId,
    kind: "firewall",
    data: firewall,
    name: wanted.name,
  });
}
