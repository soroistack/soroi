import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { toAction } from "~/providers/hetzner/actions";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawFirewall = CloudResponse<"/firewalls">["firewalls"][number];
type RawRule = RawFirewall["rules"][number];

export interface FirewallRule {
  direction: RawRule["direction"];
  protocol: RawRule["protocol"];
  port: string | null;
  // Inbound rules use sourceIps. Outbound rules use destinationIps.
  sourceIps: string[];
  destinationIps: string[];
  description: string | null;
}

export interface Firewall {
  id: number;
  name: string;
  rules: FirewallRule[];
  appliedTo: (
    | { type: "server"; serverId: number }
    | { type: "label_selector"; selector: string; serverIds: number[] }
  )[];
  labels: Record<string, string>;
  createdAt: string;
}

export function toFirewall(raw: RawFirewall): Firewall {
  return {
    id: raw.id,
    name: raw.name,
    rules: raw.rules.map((rule) => ({
      direction: rule.direction,
      protocol: rule.protocol,
      port: rule.port,
      sourceIps: rule.source_ips,
      destinationIps: rule.destination_ips,
      description: rule.description ?? null,
    })),
    appliedTo: raw.applied_to.flatMap((target): Firewall["appliedTo"] => {
      if (target.type === "server" && target.server) {
        return [{ type: "server", serverId: target.server.id }];
      }
      if (target.type === "label_selector" && target.label_selector) {
        return [
          {
            type: "label_selector",
            selector: target.label_selector.selector,
            serverIds: (target.applied_to_resources ?? []).flatMap((entry) =>
              entry.server ? [entry.server.id] : [],
            ),
          },
        ];
      }
      return [];
    }),
    labels: raw.labels ?? {},
    createdAt: raw.created,
  };
}

export function listFirewalls(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/firewalls", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.firewalls.map(toFirewall),
  );
}

export function getFirewall(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/firewalls/{id}", { path: { id } });
    return toFirewall(body.firewall);
  });
}

export interface CreateFirewallInput {
  name: string;
  labels?: Record<string, string>;
  rules: (Omit<FirewallRule, "description"> & {
    description?: string | null;
  })[];
}

// Hetzner returns the firewall at once. The apply actions are empty because Orbit applies it on server create.
export async function createFirewall(
  client: CloudClient,
  input: CreateFirewallInput,
) {
  const body = await client.post("/firewalls", {
    body: {
      name: input.name,
      labels: input.labels,
      rules: input.rules.map(toRawRule),
    },
  });
  if (!body.firewall) throw new Error("Hetzner returned no firewall.");
  return toFirewall(body.firewall);
}

function toRawRule(rule: CreateFirewallInput["rules"][number]) {
  return {
    direction: rule.direction,
    protocol: rule.protocol,
    port: rule.port ?? undefined,
    source_ips: rule.direction === "in" ? rule.sourceIps : undefined,
    destination_ips: rule.direction === "out" ? rule.destinationIps : undefined,
    description: rule.description ?? undefined,
  };
}

export async function updateFirewall(
  client: CloudClient,
  id: number,
  changes: { name?: string; labels?: Record<string, string> },
) {
  const body = await client.put("/firewalls/{id}", {
    path: { id },
    body: changes,
  });
  return toFirewall(body.firewall);
}

export async function deleteFirewall(client: CloudClient, id: number) {
  await client.delete("/firewalls/{id}", { path: { id } });
}

// Replaces every rule. Hetzner returns one action per server the firewall is applied to.
export async function setFirewallRules(
  client: CloudClient,
  id: number,
  rules: CreateFirewallInput["rules"],
) {
  const body = await client.post("/firewalls/{id}/actions/set_rules", {
    path: { id },
    body: { rules: rules.map(toRawRule) },
  });
  return body.actions.map(toAction);
}

export async function applyFirewallToServers(
  client: CloudClient,
  id: number,
  serverIds: number[],
) {
  const body = await client.post("/firewalls/{id}/actions/apply_to_resources", {
    path: { id },
    body: {
      apply_to: serverIds.map((serverId) => ({
        type: "server" as const,
        server: { id: serverId },
      })),
    },
  });
  return body.actions.map(toAction);
}

export async function removeFirewallFromServers(
  client: CloudClient,
  id: number,
  serverIds: number[],
) {
  const body = await client.post(
    "/firewalls/{id}/actions/remove_from_resources",
    {
      path: { id },
      body: {
        remove_from: serverIds.map((serverId) => ({
          type: "server" as const,
          server: { id: serverId },
        })),
      },
    },
  );
  return body.actions.map(toAction);
}
