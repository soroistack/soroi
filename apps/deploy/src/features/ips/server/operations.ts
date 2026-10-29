import type { PricingCache } from "~/features/billing/server/pricing-cache";
import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { NetworkingDeps } from "~/features/networks/server/service";
import type { PlanCost } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  defaultCloudDeps,
  findResourceByHetznerId,
  getResource,
  getResourceProvider,
  listResources,
  markGone,
  recordResource,
  requireWorkspaceCloud,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import {
  createFloatingIpInput,
  createPrimaryIpInput,
  defaultPtrAddress,
  floatingIpInput,
  floatingIpReverseDnsInput,
  floatingIpServerInput,
  ipTypeLabel,
  primaryIpInput,
  primaryIpReverseDnsInput,
  primaryIpServerInput,
} from "~/features/ips/ips";
import {
  closeIpUsage,
  openIpUsage,
  quoteFloatingIp,
  quotePrimaryIp,
  usageRef,
} from "~/features/ips/server/service";
import { LOCATIONS } from "~/features/locations/locations";
import { parseIp, rangeHasIp, toRange } from "~/features/networks/ip-ranges";
import { networkZoneOf } from "~/features/networks/networks";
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

type PrimaryIpRow = CloudResourceRow<"primary_ip">;
type FloatingIpRow = CloudResourceRow<"floating_ip">;
type ServerRow = CloudResourceRow<"server">;

// Tests pass a pricing cache backed by the fake Hetzner, so quotes never reach the pool.
export type IpDeps = NetworkingDeps & { pricing?: PricingCache };

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

function cityOf(location: string) {
  const entry = LOCATIONS.find((item) => item.code === location);
  return entry ? `${entry.city} (${entry.code})` : location;
}

function toPlanCost(
  quote: Awaited<ReturnType<typeof quotePrimaryIp>>,
): PlanCost {
  return {
    lines: quote.lines.map((line) => ({
      label: line.label,
      monthlyCents: line.monthlyCents,
    })),
    monthlyCents: quote.monthlyCents,
  };
}

async function getPrimaryIp(db: DbOrTx, workspaceId: string, id: string) {
  const row = await getResource(db, workspaceId, "primary_ip", id);
  if (!row)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Primary IP not found.",
    });
  return row;
}

async function getFloatingIp(db: DbOrTx, workspaceId: string, id: string) {
  const row = await getResource(db, workspaceId, "floating_ip", id);
  if (!row)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Floating IP not found.",
    });
  return row;
}

async function assertNewName(
  db: DbOrTx,
  workspaceId: string,
  kind: "primary_ip" | "floating_ip",
  name: string,
) {
  const rows = await listResources(db, workspaceId, kind);
  if (rows.some((row) => row.name === name)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `An IP named "${name}" already exists. Choose another name.`,
    });
  }
}

// The server an IP is on, when the workspace owns it.
function assignedServer(
  db: DbOrTx,
  workspaceId: string,
  row: { hetznerProjectId: string },
  hetznerId: number | null,
) {
  if (hetznerId === null) return Promise.resolve(null);
  return findResourceByHetznerId(db, {
    workspaceId,
    projectId: row.hetznerProjectId,
    kind: "server",
    hetznerId,
  });
}

function label(row: {
  name: string;
  data: { ip: string; type: "ipv4" | "ipv6" };
}) {
  return `${ipTypeLabel(row.data.type)} ${row.data.ip} ("${row.name}")`;
}

function mustBeOff(server: ServerRow, what: string) {
  if (server.data.status !== "off") {
    throw refuse(`Power off server "${server.name}" first. ${what}`);
  }
}

// The PTR address must be the IPv4 itself or an address inside the IPv6 block.
function ptrAddress(
  row: { data: { ip: string; type: "ipv4" | "ipv6" } },
  ip: string | undefined,
) {
  const address = ip ?? defaultPtrAddress(row.data.ip);
  const block = toRange(row.data.ip);
  const ok =
    row.data.type === "ipv4"
      ? address === row.data.ip
      : parseIp(address)?.version === 6 &&
        block !== null &&
        rangeHasIp(block, address);
  if (!ok) {
    throw refuse(`The address ${address} is not part of ${row.data.ip}.`);
  }
  return address;
}

function subjectOf(
  type: "primary_ip" | "floating_ip",
  row: { id: string; name: string } | null,
  name?: string,
) {
  return { type, id: row?.id ?? null, label: name ?? row?.name ?? "" };
}

export function createIpOperations(deps: IpDeps = defaultCloudDeps) {
  async function target(db: DbOrTx, resource: { hetznerProjectId: string }) {
    const provider = await getResourceProvider(db, resource, deps);
    return {
      projectId: resource.hetznerProjectId,
      provider,
      clock: deps.clock,
    };
  }

  async function refreshPrimary(
    db: DbOrTx,
    provider: Awaited<ReturnType<typeof target>>["provider"],
    row: PrimaryIpRow,
  ) {
    const fresh = await provider.getPrimaryIp(Number(row.hetznerId));
    if (fresh)
      await updateResourceData(db, {
        id: row.id,
        kind: "primary_ip",
        data: fresh,
      });
  }

  async function refreshFloating(
    db: DbOrTx,
    provider: Awaited<ReturnType<typeof target>>["provider"],
    row: FloatingIpRow,
  ) {
    const fresh = await provider.getFloatingIp(Number(row.hetznerId));
    if (fresh)
      await updateResourceData(db, {
        id: row.id,
        kind: "floating_ip",
        data: fresh,
      });
  }

  async function checkPrimaryAssign(
    db: DbOrTx,
    workspaceId: string,
    input: { primaryIpId: string; serverId: string },
  ) {
    const ip = await getPrimaryIp(db, workspaceId, input.primaryIpId);
    const server = await getOwnedServer(
      db,
      workspaceId,
      input.serverId,
      ip.hetznerProjectId,
    );
    if (ip.data.assignee)
      throw refuse(`${label(ip)} is already assigned. Unassign it first.`);
    if (server.data.location !== ip.data.location) {
      throw refuse(
        `${label(ip)} is in ${cityOf(ip.data.location)} and server "${server.name}" is in ${cityOf(server.data.location)}. A primary IP stays in its location.`,
      );
    }
    const current =
      ip.data.type === "ipv4" ? server.data.ipv4 : server.data.ipv6;
    if (current) {
      throw refuse(
        `Server "${server.name}" already has the primary ${ipTypeLabel(ip.data.type)} ${current}. Unassign that one first.`,
      );
    }
    mustBeOff(
      server,
      "Hetzner assigns primary IPs only to servers that are off.",
    );
    return { ip, server };
  }

  async function checkPrimaryUnassign(
    db: DbOrTx,
    workspaceId: string,
    primaryIpId: string,
  ) {
    const ip = await getPrimaryIp(db, workspaceId, primaryIpId);
    const server = await assignedServer(
      db,
      workspaceId,
      ip,
      ip.data.assignee?.id ?? null,
    );
    if (!server) throw refuse(`${label(ip)} is not assigned to a server.`);
    mustBeOff(
      server,
      "Hetzner unassigns primary IPs only from servers that are off.",
    );
    return { ip, server };
  }

  const createPrimary = defineOperation({
    name: "primary_ip.create",
    description:
      "Creates an unassigned primary IP (ipv4 or ipv6) in a location. Assign it to a powered-off server in the same location with primary_ip_assign. Paid monthly while it exists; an IPv4 counts against the workspace quota.",
    input: createPrimaryIpInput,
    plan: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, "primary_ip", input.name);
      const quote = await quotePrimaryIp(input, deps.pricing);
      return {
        summary: `Create primary ${ipTypeLabel(input.type)} "${input.name}"`,
        effects: [
          `Create primary ${ipTypeLabel(input.type)} "${input.name}" in ${cityOf(input.location)}`,
          input.autoDelete
            ? "It is deleted with the server it is assigned to"
            : "It stays when the server it is assigned to is deleted",
          "It is billed every month until you delete it, also while unassigned",
        ],
        destructive: false,
        paid: true,
        cost: toPlanCost(quote),
        quota: input.type === "ipv4" ? { primaryIpv4: 1 } : undefined,
        subject: subjectOf("primary_ip", null, input.name),
      };
    },
    execute: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, "primary_ip", input.name);
      const quote = await quotePrimaryIp(input, deps.pricing);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const created = await callHetzner(
        "Orbit could not create the primary IP.",
        () =>
          cloud.provider.createPrimaryIp({
            name: cloud.toHetznerName(input.name),
            type: input.type,
            location: input.location,
            autoDelete: input.autoDelete,
            labels: cloud.labels,
          }),
      );
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "primary_ip",
        data: created,
        name: input.name,
      });
      await openIpUsage({
        db,
        workspaceId: workspace.id,
        resourceRef: usageRef(cloud.projectId, "primary_ip", created.id),
        quote,
      });
      return { id: row.id, name: row.name, ip: created.ip };
    },
  });

  const assignPrimary = defineOperation({
    name: "primary_ip.assign",
    description:
      "Assigns an unassigned primary IP to a powered-off server in the same location that has no primary IP of that type. Free.",
    input: primaryIpServerInput,
    plan: async ({ db, workspace }, input) => {
      const { ip, server } = await checkPrimaryAssign(db, workspace.id, input);
      return {
        summary: `Assign ${ip.data.ip} to server "${server.name}"`,
        effects: [`Assign primary ${label(ip)} to server "${server.name}"`],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf("primary_ip", ip),
      };
    },
    execute: async (ctx, input) => {
      const { ip, server } = await checkPrimaryAssign(
        ctx.db,
        ctx.workspace.id,
        input,
      );
      const cloud = await target(ctx.db, ip);
      const action = await callHetzner("Orbit could not assign the IP.", () =>
        cloud.provider.assignPrimaryIp(
          Number(ip.hetznerId),
          Number(server.hetznerId),
        ),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshPrimary(ctx.db, cloud.provider, ip);
      await refreshServer(ctx.db, cloud.provider, server);
      return { id: ip.id, serverId: server.id };
    },
  });

  const unassignPrimary = defineOperation({
    name: "primary_ip.unassign",
    description:
      "Unassigns a primary IP from its powered-off server. The server loses this public address. The IP stays in the workspace and is still billed.",
    input: primaryIpInput,
    plan: async ({ db, workspace }, input) => {
      const { ip, server } = await checkPrimaryUnassign(
        db,
        workspace.id,
        input.primaryIpId,
      );
      return {
        summary: `Unassign ${ip.data.ip} from server "${server.name}"`,
        effects: [
          `Unassign primary ${label(ip)} from server "${server.name}"`,
          `Server "${server.name}" loses this public address. It is unreachable on it.`,
          "The IP stays in the workspace and is still billed",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf("primary_ip", ip),
      };
    },
    execute: async (ctx, input) => {
      const { ip, server } = await checkPrimaryUnassign(
        ctx.db,
        ctx.workspace.id,
        input.primaryIpId,
      );
      const cloud = await target(ctx.db, ip);
      const action = await callHetzner("Orbit could not unassign the IP.", () =>
        cloud.provider.unassignPrimaryIp(Number(ip.hetznerId)),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshPrimary(ctx.db, cloud.provider, ip);
      await refreshServer(ctx.db, cloud.provider, server);
      return { id: ip.id, serverId: server.id };
    },
  });

  const setPrimaryReverseDns = defineOperation({
    name: "primary_ip.setReverseDns",
    description:
      "Sets the reverse DNS (PTR) host name of a primary IP, or resets it with dnsPtr null. For an IPv6 block pass ip, an address inside it. Free.",
    input: primaryIpReverseDnsInput,
    plan: async ({ db, workspace }, input) => {
      const ip = await getPrimaryIp(db, workspace.id, input.primaryIpId);
      const address = ptrAddress(ip, input.ip);
      return {
        summary: `Set reverse DNS of ${address}`,
        effects: [
          input.dnsPtr
            ? `Set reverse DNS of ${address} to ${input.dnsPtr}`
            : `Reset reverse DNS of ${address} to the default`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf("primary_ip", ip),
      };
    },
    execute: async (ctx, input) => {
      const ip = await getPrimaryIp(
        ctx.db,
        ctx.workspace.id,
        input.primaryIpId,
      );
      const address = ptrAddress(ip, input.ip);
      const cloud = await target(ctx.db, ip);
      const action = await callHetzner(
        "Orbit could not set the reverse DNS.",
        () =>
          cloud.provider.changePrimaryIpDnsPtr(Number(ip.hetznerId), {
            ip: address,
            dnsPtr: input.dnsPtr,
          }),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshPrimary(ctx.db, cloud.provider, ip);
      return { id: ip.id, ip: address, dnsPtr: input.dnsPtr };
    },
  });

  async function checkPrimaryDelete(
    db: DbOrTx,
    workspaceId: string,
    primaryIpId: string,
  ) {
    const ip = await getPrimaryIp(db, workspaceId, primaryIpId);
    const server = await assignedServer(
      db,
      workspaceId,
      ip,
      ip.data.assignee?.id ?? null,
    );
    if (server)
      mustBeOff(
        server,
        "Hetzner deletes an assigned primary IP only while its server is off.",
      );
    return { ip, server };
  }

  const deletePrimary = defineOperation({
    name: "primary_ip.delete",
    description:
      "Deletes a primary IP for good. The address is released and billing stops. An assigned IP needs its server powered off.",
    input: primaryIpInput,
    plan: async ({ db, workspace }, input) => {
      const { ip, server } = await checkPrimaryDelete(
        db,
        workspace.id,
        input.primaryIpId,
      );
      return {
        summary: `Delete primary IP ${ip.data.ip}`,
        effects: [
          `Delete primary ${label(ip)}. The address is released and cannot be restored.`,
          ...(server
            ? [`Server "${server.name}" loses this public address`]
            : []),
          "Billing for this IP stops",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf("primary_ip", ip),
      };
    },
    execute: async (ctx, input) => {
      const { ip, server } = await checkPrimaryDelete(
        ctx.db,
        ctx.workspace.id,
        input.primaryIpId,
      );
      const provider = await getResourceProvider(ctx.db, ip, deps);
      try {
        await provider.deletePrimaryIp(Number(ip.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) {
          throw explainHetznerError(
            error,
            "Orbit could not delete the primary IP.",
          );
        }
      }
      await markGone(ctx.db, ip.id);
      await closeIpUsage(
        ctx.db,
        ctx.workspace.id,
        usageRef(ip.hetznerProjectId, "primary_ip", ip.hetznerId),
      );
      if (server) await refreshServer(ctx.db, provider, server);
      return { id: ip.id, ip: ip.data.ip };
    },
  });

  async function checkFloatingAssign(
    db: DbOrTx,
    workspaceId: string,
    input: { floatingIpId: string; serverId: string },
  ) {
    const ip = await getFloatingIp(db, workspaceId, input.floatingIpId);
    const server = await getOwnedServer(
      db,
      workspaceId,
      input.serverId,
      ip.hetznerProjectId,
    );
    if (ip.data.serverId === Number(server.hetznerId)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `${label(ip)} is already on server "${server.name}".`,
      });
    }
    const ipZone = networkZoneOf(ip.data.homeLocation);
    const serverZone = networkZoneOf(server.data.location);
    if (ipZone !== serverZone) {
      throw refuse(
        `${label(ip)} lives in network zone ${ipZone ?? ip.data.homeLocation}. Server "${server.name}" is in ${serverZone ?? server.data.location}. Pick a server in ${ipZone ?? "the same zone"}.`,
      );
    }
    const previous = await assignedServer(
      db,
      workspaceId,
      ip,
      ip.data.serverId,
    );
    return { ip, server, previous };
  }

  async function checkFloatingUnassign(
    db: DbOrTx,
    workspaceId: string,
    floatingIpId: string,
  ) {
    const ip = await getFloatingIp(db, workspaceId, floatingIpId);
    if (ip.data.serverId === null)
      throw refuse(`${label(ip)} is not assigned to a server.`);
    const server = await assignedServer(db, workspaceId, ip, ip.data.serverId);
    return { ip, server };
  }

  const createFloating = defineOperation({
    name: "floating_ip.create",
    description:
      "Creates a floating IP (ipv4 or ipv6) with a home location. It can move between servers in the home location's network zone with floating_ip_assign. Paid monthly while it exists.",
    input: createFloatingIpInput,
    plan: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, "floating_ip", input.name);
      const quote = await quoteFloatingIp(
        { type: input.type, location: input.homeLocation },
        deps.pricing,
      );
      return {
        summary: `Create floating ${ipTypeLabel(input.type)} "${input.name}"`,
        effects: [
          `Create floating ${ipTypeLabel(input.type)} "${input.name}" with home ${cityOf(input.homeLocation)}`,
          `It can move between servers in ${networkZoneOf(input.homeLocation) ?? "its network zone"}`,
          "It is billed every month until you delete it, also while unassigned",
        ],
        destructive: false,
        paid: true,
        cost: toPlanCost(quote),
        subject: subjectOf("floating_ip", null, input.name),
      };
    },
    execute: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, "floating_ip", input.name);
      const quote = await quoteFloatingIp(
        { type: input.type, location: input.homeLocation },
        deps.pricing,
      );
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const created = await callHetzner(
        "Orbit could not create the floating IP.",
        () =>
          cloud.provider.createFloatingIp({
            name: cloud.toHetznerName(input.name),
            type: input.type,
            homeLocation: input.homeLocation,
            description: input.description,
            labels: cloud.labels,
          }),
      );
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "floating_ip",
        data: created,
        name: input.name,
      });
      await openIpUsage({
        db,
        workspaceId: workspace.id,
        resourceRef: usageRef(cloud.projectId, "floating_ip", created.id),
        quote,
      });
      return { id: row.id, name: row.name, ip: created.ip };
    },
  });

  const assignFloating = defineOperation({
    name: "floating_ip.assign",
    description:
      "Assigns a floating IP to a server in the same network zone as its home location. If it is on another server, it moves. Configure the address inside the server's OS too. Free.",
    input: floatingIpServerInput,
    plan: async ({ db, workspace }, input) => {
      const { ip, server, previous } = await checkFloatingAssign(
        db,
        workspace.id,
        input,
      );
      return {
        summary: `Assign ${ip.data.ip} to server "${server.name}"`,
        effects: [
          previous
            ? `Move floating ${label(ip)} from server "${previous.name}" to server "${server.name}"`
            : `Assign floating ${label(ip)} to server "${server.name}"`,
          ...(previous
            ? [
                `Server "${previous.name}" stops receiving traffic for ${ip.data.ip}`,
              ]
            : []),
          "Configure the address on the server's network interface",
        ],
        destructive: previous !== null,
        paid: false,
        cost: FREE,
        subject: subjectOf("floating_ip", ip),
      };
    },
    execute: async (ctx, input) => {
      const { ip, server, previous } = await checkFloatingAssign(
        ctx.db,
        ctx.workspace.id,
        input,
      );
      const cloud = await target(ctx.db, ip);
      const action = await callHetzner(
        "Orbit could not assign the floating IP.",
        () =>
          cloud.provider.assignFloatingIp(
            Number(ip.hetznerId),
            Number(server.hetznerId),
          ),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshFloating(ctx.db, cloud.provider, ip);
      await refreshServer(ctx.db, cloud.provider, server);
      if (previous) await refreshServer(ctx.db, cloud.provider, previous);
      return { id: ip.id, serverId: server.id };
    },
  });

  const unassignFloating = defineOperation({
    name: "floating_ip.unassign",
    description:
      "Unassigns a floating IP from its server. Traffic to the address stops. The IP stays in the workspace and is still billed.",
    input: floatingIpInput,
    plan: async ({ db, workspace }, input) => {
      const { ip, server } = await checkFloatingUnassign(
        db,
        workspace.id,
        input.floatingIpId,
      );
      const name = server ? `server "${server.name}"` : "its server";
      return {
        summary: `Unassign ${ip.data.ip} from ${name}`,
        effects: [
          `Unassign floating ${label(ip)} from ${name}`,
          `Traffic to ${ip.data.ip} stops`,
          "The IP stays in the workspace and is still billed",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf("floating_ip", ip),
      };
    },
    execute: async (ctx, input) => {
      const { ip, server } = await checkFloatingUnassign(
        ctx.db,
        ctx.workspace.id,
        input.floatingIpId,
      );
      const cloud = await target(ctx.db, ip);
      const action = await callHetzner(
        "Orbit could not unassign the floating IP.",
        () => cloud.provider.unassignFloatingIp(Number(ip.hetznerId)),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshFloating(ctx.db, cloud.provider, ip);
      if (server) await refreshServer(ctx.db, cloud.provider, server);
      return { id: ip.id };
    },
  });

  const setFloatingReverseDns = defineOperation({
    name: "floating_ip.setReverseDns",
    description:
      "Sets the reverse DNS (PTR) host name of a floating IP, or resets it with dnsPtr null. For an IPv6 block pass ip, an address inside it. Free.",
    input: floatingIpReverseDnsInput,
    plan: async ({ db, workspace }, input) => {
      const ip = await getFloatingIp(db, workspace.id, input.floatingIpId);
      const address = ptrAddress(ip, input.ip);
      return {
        summary: `Set reverse DNS of ${address}`,
        effects: [
          input.dnsPtr
            ? `Set reverse DNS of ${address} to ${input.dnsPtr}`
            : `Reset reverse DNS of ${address} to the default`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf("floating_ip", ip),
      };
    },
    execute: async (ctx, input) => {
      const ip = await getFloatingIp(
        ctx.db,
        ctx.workspace.id,
        input.floatingIpId,
      );
      const address = ptrAddress(ip, input.ip);
      const cloud = await target(ctx.db, ip);
      const action = await callHetzner(
        "Orbit could not set the reverse DNS.",
        () =>
          cloud.provider.changeFloatingIpDnsPtr(Number(ip.hetznerId), {
            ip: address,
            dnsPtr: input.dnsPtr,
          }),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshFloating(ctx.db, cloud.provider, ip);
      return { id: ip.id, ip: address, dnsPtr: input.dnsPtr };
    },
  });

  const deleteFloating = defineOperation({
    name: "floating_ip.delete",
    description:
      "Deletes a floating IP for good. It is unassigned first, the address is released and billing stops.",
    input: floatingIpInput,
    plan: async ({ db, workspace }, input) => {
      const ip = await getFloatingIp(db, workspace.id, input.floatingIpId);
      const server = await assignedServer(
        db,
        workspace.id,
        ip,
        ip.data.serverId,
      );
      return {
        summary: `Delete floating IP ${ip.data.ip}`,
        effects: [
          `Delete floating ${label(ip)}. The address is released and cannot be restored.`,
          ...(server
            ? [
                `Server "${server.name}" stops receiving traffic for ${ip.data.ip}`,
              ]
            : []),
          "Billing for this IP stops",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf("floating_ip", ip),
      };
    },
    execute: async (ctx, input) => {
      const ip = await getFloatingIp(
        ctx.db,
        ctx.workspace.id,
        input.floatingIpId,
      );
      const server = await assignedServer(
        ctx.db,
        ctx.workspace.id,
        ip,
        ip.data.serverId,
      );
      const provider = await getResourceProvider(ctx.db, ip, deps);
      try {
        await provider.deleteFloatingIp(Number(ip.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) {
          throw explainHetznerError(
            error,
            "Orbit could not delete the floating IP.",
          );
        }
      }
      await markGone(ctx.db, ip.id);
      await closeIpUsage(
        ctx.db,
        ctx.workspace.id,
        usageRef(ip.hetznerProjectId, "floating_ip", ip.hetznerId),
      );
      if (server) await refreshServer(ctx.db, provider, server);
      return { id: ip.id, ip: ip.data.ip };
    },
  });

  return {
    createPrimary,
    assignPrimary,
    unassignPrimary,
    setPrimaryReverseDns,
    deletePrimary,
    createFloating,
    assignFloating,
    unassignFloating,
    setFloatingReverseDns,
    deleteFloating,
  };
}

export const ipOperations = createIpOperations();
