import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { FirewallRuleInput } from "~/features/firewalls/firewalls";
import type { NetworkingDeps } from "~/features/networks/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  defaultCloudDeps,
  getResource,
  getResourceProvider,
  listResources,
  markGone,
  recordResource,
  requireWorkspaceCloud,
  updateResourceData,
  validateTenantOutboundRules,
} from "~/features/cloud-resources/server/service";
import {
  createFirewallInput,
  deleteFirewallInput,
  describeRule,
  EGRESS_GUARD_NOTE,
  firewallServersInput,
  MAX_FIREWALLS_PER_SERVER,
  normalizeRule,
  renameFirewallInput,
  setFirewallRulesInput,
} from "~/features/firewalls/firewalls";
import {
  appliedServerIds,
  appliedServers,
} from "~/features/firewalls/server/service";
import {
  callHetzner,
  explainHetznerError,
  finishActions,
  getOwnedServer,
  refreshServer,
} from "~/features/networks/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { hasHetznerCode } from "~/providers/hetzner/errors";

type FirewallRow = CloudResourceRow<"firewall">;

const NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Firewall not found." });

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

// getResource filters by workspace, so the Orbit system firewall (no workspace) is never found here.
async function getFirewall(
  db: DbOrTx,
  workspaceId: string,
  firewallId: string,
) {
  const firewall = await getResource(db, workspaceId, "firewall", firewallId);
  if (!firewall) throw NOT_FOUND();
  return firewall;
}

async function assertNewName(
  db: DbOrTx,
  workspaceId: string,
  name: string,
  exceptId?: string,
) {
  const firewalls = await listResources(db, workspaceId, "firewall");
  if (
    firewalls.some(
      (firewall) => firewall.name === name && firewall.id !== exceptId,
    )
  ) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `A firewall named "${name}" already exists. Choose another name.`,
    });
  }
}

// Schema validation already ran. Execute checks again, because the rules reach Hetzner from here.
function toProviderRules(rules: FirewallRuleInput[]) {
  const normalized = rules.map(normalizeRule);
  const outbound = validateTenantOutboundRules(normalized);
  if (!outbound.ok) throw refuse(outbound.reason);
  return normalized.map((rule) => ({
    direction: rule.direction,
    protocol: rule.protocol,
    port: rule.port,
    sourceIps: rule.direction === "in" ? rule.ips : [],
    destinationIps: rule.direction === "out" ? rule.ips : [],
    description: rule.description,
  }));
}

function ruleEffects(rules: FirewallRuleInput[]) {
  if (rules.length === 0) return ["No rules: all inbound traffic is blocked"];
  const lines = rules.map((rule) => describeRule(normalizeRule(rule)));
  if (!rules.some((rule) => rule.direction === "out")) {
    lines.push("All outbound traffic is allowed, except mail ports 25 and 465");
  }
  return lines;
}

function serverList(servers: { name: string }[]) {
  return servers.map((server) => `"${server.name}"`).join(", ");
}

function subject(
  firewall: { id: string; name: string } | null,
  label?: string,
) {
  return {
    type: "firewall" as const,
    id: firewall?.id ?? null,
    label: label ?? firewall?.name ?? "",
  };
}

async function loadServers(
  db: DbOrTx,
  workspaceId: string,
  firewall: FirewallRow,
  serverIds: string[],
) {
  const unique = [...new Set(serverIds)];
  return Promise.all(
    unique.map((serverId) =>
      getOwnedServer(db, workspaceId, serverId, firewall.hetznerProjectId),
    ),
  );
}

async function checkApply(
  db: DbOrTx,
  workspaceId: string,
  input: { firewallId: string; serverIds: string[] },
) {
  const firewall = await getFirewall(db, workspaceId, input.firewallId);
  const servers = await loadServers(db, workspaceId, firewall, input.serverIds);
  const applied = appliedServerIds(firewall);
  const already = servers.filter((server) =>
    applied.has(Number(server.hetznerId)),
  );
  if (already.length > 0) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `Firewall "${firewall.name}" already protects ${serverList(already)}.`,
    });
  }
  const full = servers.filter(
    (server) => server.data.firewallIds.length >= MAX_FIREWALLS_PER_SERVER,
  );
  if (full.length > 0) {
    throw refuse(
      `${serverList(full)} already ${full.length === 1 ? "has" : "have"} ${MAX_FIREWALLS_PER_SERVER} firewalls, including the Orbit egress guard. Remove one first.`,
    );
  }
  return { firewall, servers };
}

async function checkRemove(
  db: DbOrTx,
  workspaceId: string,
  input: { firewallId: string; serverIds: string[] },
) {
  const firewall = await getFirewall(db, workspaceId, input.firewallId);
  const servers = await loadServers(db, workspaceId, firewall, input.serverIds);
  const applied = appliedServerIds(firewall);
  const missing = servers.filter(
    (server) => !applied.has(Number(server.hetznerId)),
  );
  if (missing.length > 0) {
    throw refuse(
      `Firewall "${firewall.name}" does not protect ${serverList(missing)}.`,
    );
  }
  return { firewall, servers };
}

export function createFirewallOperations(
  deps: NetworkingDeps = defaultCloudDeps,
) {
  async function target(db: DbOrTx, resource: { hetznerProjectId: string }) {
    const provider = await getResourceProvider(db, resource, deps);
    return {
      projectId: resource.hetznerProjectId,
      provider,
      clock: deps.clock,
    };
  }

  async function refreshFirewall(
    db: DbOrTx,
    provider: Awaited<ReturnType<typeof target>>["provider"],
    firewall: FirewallRow,
  ) {
    const fresh = await provider.getFirewall(Number(firewall.hetznerId));
    if (fresh)
      await updateResourceData(db, {
        id: firewall.id,
        kind: "firewall",
        data: fresh,
      });
  }

  const create = defineOperation({
    name: "firewall.create",
    description:
      "Creates a firewall with inbound rules and optional outbound rules (protocol tcp, udp, icmp, gre or esp; port or range for tcp/udp; CIDR ranges). Outbound TCP 25 and 465 are always blocked and rules that open them are refused. Apply it to servers with firewall_apply. Free.",
    input: createFirewallInput,
    plan: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, input.name);
      toProviderRules(input.rules);
      return {
        summary: `Create firewall "${input.name}"`,
        effects: [
          `Create firewall "${input.name}"`,
          ...ruleEffects(input.rules),
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subject(null, input.name),
      };
    },
    execute: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, input.name);
      const rules = toProviderRules(input.rules);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const firewall = await callHetzner(
        "Orbit could not create the firewall.",
        () =>
          cloud.provider.createFirewall({
            name: cloud.toHetznerName(input.name),
            labels: cloud.labels,
            rules,
          }),
      );
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "firewall",
        data: firewall,
        name: input.name,
      });
      return { id: row.id, name: row.name, rules: firewall.rules.length };
    },
  });

  const setRules = defineOperation({
    name: "firewall.setRules",
    description:
      "Replaces all rules of a firewall. Servers that use it get the new rules at once. Outbound TCP 25 and 465 stay blocked and rules that open them are refused.",
    input: setFirewallRulesInput,
    plan: async ({ db, workspace }, input) => {
      const firewall = await getFirewall(db, workspace.id, input.firewallId);
      toProviderRules(input.rules);
      const servers = appliedServers(
        firewall,
        await listResources(db, workspace.id, "server"),
      );
      return {
        summary: `Replace the rules of firewall "${firewall.name}"`,
        effects: [
          `Replace all ${firewall.data.rules.length} rules of firewall "${firewall.name}" with:`,
          ...ruleEffects(input.rules),
          ...(servers.length > 0
            ? [`The new rules apply at once to ${serverList(servers)}`]
            : []),
        ],
        // New rules can cut off access to running servers.
        destructive: servers.length > 0,
        paid: false,
        cost: FREE,
        subject: subject(firewall),
      };
    },
    execute: async (ctx, input) => {
      const firewall = await getFirewall(
        ctx.db,
        ctx.workspace.id,
        input.firewallId,
      );
      const rules = toProviderRules(input.rules);
      const cloud = await target(ctx.db, firewall);
      const actions = await callHetzner(
        "Orbit could not change the rules.",
        () =>
          cloud.provider.setFirewallRules(Number(firewall.hetznerId), rules),
      );
      await finishActions(ctx, cloud, actions);
      await refreshFirewall(ctx.db, cloud.provider, firewall);
      return { id: firewall.id, rules: rules.length };
    },
  });

  const apply = defineOperation({
    name: "firewall.apply",
    description:
      "Applies a firewall to servers. Inbound traffic to them is then allowed only as the rules of their firewalls allow. Free.",
    input: firewallServersInput,
    plan: async ({ db, workspace }, input) => {
      const { firewall, servers } = await checkApply(db, workspace.id, input);
      return {
        summary: `Apply firewall "${firewall.name}" to ${servers.length === 1 ? `"${servers[0]?.name}"` : `${servers.length} servers`}`,
        effects: [
          `Apply firewall "${firewall.name}" to ${serverList(servers)}`,
          "Inbound traffic is allowed only where a rule of the server's firewalls allows it",
          EGRESS_GUARD_NOTE,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subject(firewall),
      };
    },
    execute: async (ctx, input) => {
      const { firewall, servers } = await checkApply(
        ctx.db,
        ctx.workspace.id,
        input,
      );
      const cloud = await target(ctx.db, firewall);
      const actions = await callHetzner(
        "Orbit could not apply the firewall.",
        () =>
          cloud.provider.applyFirewallToServers(
            Number(firewall.hetznerId),
            servers.map((server) => Number(server.hetznerId)),
          ),
      );
      await finishActions(ctx, cloud, actions);
      await refreshFirewall(ctx.db, cloud.provider, firewall);
      for (const server of servers)
        await refreshServer(ctx.db, cloud.provider, server);
      return { id: firewall.id, serverIds: servers.map((server) => server.id) };
    },
  });

  const remove = defineOperation({
    name: "firewall.remove",
    description:
      "Removes a firewall from servers. Traffic that only this firewall allowed stops. The Orbit egress guard stays on every server.",
    input: firewallServersInput,
    plan: async ({ db, workspace }, input) => {
      const { firewall, servers } = await checkRemove(db, workspace.id, input);
      return {
        summary: `Remove firewall "${firewall.name}" from ${servers.length === 1 ? `"${servers[0]?.name}"` : `${servers.length} servers`}`,
        effects: [
          `Remove firewall "${firewall.name}" from ${serverList(servers)}`,
          "Traffic that only this firewall allowed stops",
          `${EGRESS_GUARD_NOTE}. It stays on every server`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subject(firewall),
      };
    },
    execute: async (ctx, input) => {
      const { firewall, servers } = await checkRemove(
        ctx.db,
        ctx.workspace.id,
        input,
      );
      const cloud = await target(ctx.db, firewall);
      const actions = await callHetzner(
        "Orbit could not remove the firewall.",
        () =>
          cloud.provider.removeFirewallFromServers(
            Number(firewall.hetznerId),
            servers.map((server) => Number(server.hetznerId)),
          ),
      );
      await finishActions(ctx, cloud, actions);
      await refreshFirewall(ctx.db, cloud.provider, firewall);
      for (const server of servers)
        await refreshServer(ctx.db, cloud.provider, server);
      return { id: firewall.id, serverIds: servers.map((server) => server.id) };
    },
  });

  const rename = defineOperation({
    name: "firewall.rename",
    description: "Renames a firewall. Free.",
    input: renameFirewallInput,
    plan: async ({ db, workspace }, input) => {
      const firewall = await getFirewall(db, workspace.id, input.firewallId);
      await assertNewName(db, workspace.id, input.name, firewall.id);
      return {
        summary: `Rename firewall "${firewall.name}" to "${input.name}"`,
        effects: [`Rename firewall "${firewall.name}" to "${input.name}"`],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subject(firewall),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const firewall = await getFirewall(db, workspace.id, input.firewallId);
      await assertNewName(db, workspace.id, input.name, firewall.id);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const provider = await getResourceProvider(db, firewall, deps);
      const updated = await callHetzner(
        "Orbit could not rename the firewall.",
        () =>
          provider.updateFirewall(Number(firewall.hetznerId), {
            name: cloud.toHetznerName(input.name),
          }),
      );
      await updateResourceData(db, {
        id: firewall.id,
        kind: "firewall",
        data: updated,
        name: input.name,
      });
      return { id: firewall.id, name: input.name };
    },
  });

  const deleteFirewall = defineOperation({
    name: "firewall.delete",
    description:
      "Deletes a firewall. Orbit first removes it from every server it protects. The Orbit egress guard stays on every server.",
    input: deleteFirewallInput,
    plan: async ({ db, workspace }, input) => {
      const firewall = await getFirewall(db, workspace.id, input.firewallId);
      const servers = appliedServers(
        firewall,
        await listResources(db, workspace.id, "server"),
      );
      return {
        summary: `Delete firewall "${firewall.name}"`,
        effects: [
          ...(servers.length > 0
            ? [
                `Remove firewall "${firewall.name}" from ${serverList(servers)}`,
                "Traffic that only this firewall allowed stops",
              ]
            : []),
          `Delete firewall "${firewall.name}" and its ${firewall.data.rules.length} rules`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subject(firewall),
      };
    },
    execute: async (ctx, input) => {
      const firewall = await getFirewall(
        ctx.db,
        ctx.workspace.id,
        input.firewallId,
      );
      const cloud = await target(ctx.db, firewall);
      const fresh = await cloud.provider.getFirewall(
        Number(firewall.hetznerId),
      );
      if (fresh) {
        const serverIds = [
          ...new Set(
            fresh.appliedTo.flatMap((entry) =>
              entry.type === "server" ? [entry.serverId] : [],
            ),
          ),
        ];
        if (serverIds.length > 0) {
          const actions = await callHetzner(
            "Orbit could not detach the firewall.",
            () => cloud.provider.removeFirewallFromServers(fresh.id, serverIds),
          );
          await finishActions(ctx, cloud, actions);
        }
        try {
          await cloud.provider.deleteFirewall(fresh.id);
        } catch (error) {
          if (!hasHetznerCode(error, "not_found")) {
            throw explainHetznerError(
              error,
              "Orbit could not delete the firewall.",
            );
          }
        }
      }
      await markGone(ctx.db, firewall.id);
      const servers = appliedServers(
        firewall,
        await listResources(ctx.db, ctx.workspace.id, "server"),
      );
      for (const server of servers)
        await refreshServer(ctx.db, cloud.provider, server);
      return { id: firewall.id, name: firewall.name };
    },
  });

  return { create, setRules, apply, remove, rename, delete: deleteFirewall };
}

export const firewallOperations = createFirewallOperations();
