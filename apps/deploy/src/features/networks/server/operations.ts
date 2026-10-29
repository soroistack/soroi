import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { NetworkingDeps } from "~/features/networks/server/hetzner-actions";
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
} from "~/features/cloud-resources/server/service";
import {
  firstSubnet,
  parseIpv4,
  rangeHasIp,
  rangesOverlap,
  toRange,
} from "~/features/networks/ip-ranges";
import {
  addSubnetInput,
  attachServerInput,
  createNetworkInput,
  deleteNetworkInput,
  deleteSubnetInput,
  detachServerInput,
  networkZoneOf,
  renameNetworkInput,
  subnetOutsideReason,
} from "~/features/networks/networks";
import {
  callHetzner,
  explainHetznerError,
  finishActions,
  getOwnedServer,
  refreshServer,
} from "~/features/networks/server/hetzner-actions";
import { attachedServers } from "~/features/networks/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { hasHetznerCode } from "~/providers/hetzner/errors";

type NetworkRow = CloudResourceRow<"network">;

const NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Network not found." });

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

async function getNetwork(db: DbOrTx, workspaceId: string, networkId: string) {
  const network = await getResource(db, workspaceId, "network", networkId);
  if (!network) throw NOT_FOUND();
  return network;
}

async function assertNewName(
  db: DbOrTx,
  workspaceId: string,
  name: string,
  exceptId?: string,
) {
  const networks = await listResources(db, workspaceId, "network");
  if (
    networks.some((network) => network.name === name && network.id !== exceptId)
  ) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `A network named "${name}" already exists. Choose another name.`,
    });
  }
}

function subnetLabel(subnet: { ipRange: string | null; networkZone: string }) {
  return `${subnet.ipRange ?? "unknown range"} in ${subnet.networkZone}`;
}

function checkNewSubnet(network: NetworkRow, ipRange: string) {
  const outside = subnetOutsideReason(network.data.ipRange, ipRange);
  if (outside) throw refuse(outside);
  const range = toRange(ipRange);
  const clash = network.data.subnets.find((subnet) => {
    const other = subnet.ipRange ? toRange(subnet.ipRange) : null;
    return range !== null && other !== null && rangesOverlap(range, other);
  });
  if (clash) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `The range ${ipRange} overlaps the subnet ${subnetLabel(clash)}.`,
    });
  }
}

// Checks what Hetzner would refuse, so the plan explains it before anything runs.
async function checkAttach(
  db: DbOrTx,
  workspaceId: string,
  input: { networkId: string; serverId: string; ip?: string },
) {
  const network = await getNetwork(db, workspaceId, input.networkId);
  const server = await getOwnedServer(
    db,
    workspaceId,
    input.serverId,
    network.hetznerProjectId,
  );
  const servers = await listResources(db, workspaceId, "server");
  const attached = attachedServers(network, servers);
  if (attached.some((entry) => entry.server.id === server.id)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `Server "${server.name}" is already in network "${network.name}".`,
    });
  }
  const zone = networkZoneOf(server.data.location);
  const subnets = network.data.subnets.filter(
    (subnet) => subnet.networkZone === zone,
  );
  if (!zone || subnets.length === 0) {
    throw refuse(
      `Server "${server.name}" is in network zone ${zone ?? server.data.location}. Network "${network.name}" has no subnet there. Add a subnet in ${zone ?? "that zone"} first.`,
    );
  }
  if (input.ip !== undefined) {
    const ip = input.ip;
    const subnet = subnets.find((entry) => {
      const range = entry.ipRange ? toRange(entry.ipRange) : null;
      return range !== null && rangeHasIp(range, ip);
    });
    if (!subnet) {
      throw refuse(
        `The IP ${ip} is not inside a subnet in ${zone}. Use an IP from ${subnets.map((entry) => entry.ipRange).join(", ")}.`,
      );
    }
    const networkStart = toRange(network.data.ipRange)?.start;
    if (parseIpv4(ip) === networkStart || subnet.gateway === ip) {
      throw refuse(
        `The IP ${ip} is reserved for the network and its gateway. Pick another IP.`,
      );
    }
    const used = attached.find((entry) => entry.privateIp === ip);
    if (used) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `Server "${used.server.name}" already uses ${ip}. Pick another IP.`,
      });
    }
  }
  return { network, server, zone, subnets };
}

async function checkDetach(
  db: DbOrTx,
  workspaceId: string,
  input: { networkId: string; serverId: string },
) {
  const network = await getNetwork(db, workspaceId, input.networkId);
  const server = await getOwnedServer(
    db,
    workspaceId,
    input.serverId,
    network.hetznerProjectId,
  );
  const link = server.data.privateNetworks.find(
    (net) => net.networkId === Number(network.hetznerId),
  );
  if (!link) {
    throw refuse(
      `Server "${server.name}" is not in network "${network.name}".`,
    );
  }
  return { network, server, privateIp: link.ip };
}

async function checkDeleteSubnet(
  db: DbOrTx,
  workspaceId: string,
  input: { networkId: string; ipRange: string },
) {
  const network = await getNetwork(db, workspaceId, input.networkId);
  const subnet = network.data.subnets.find(
    (entry) => entry.ipRange === input.ipRange,
  );
  if (!subnet)
    throw refuse(`Network "${network.name}" has no subnet ${input.ipRange}.`);
  const range = toRange(input.ipRange);
  const servers = await listResources(db, workspaceId, "server");
  const inside = attachedServers(network, servers).filter(
    (entry) => range !== null && rangeHasIp(range, entry.privateIp),
  );
  if (inside.length > 0) {
    throw refuse(
      `Detach ${inside.map((entry) => `"${entry.server.name}"`).join(", ")} from the subnet first.`,
    );
  }
  return { network, subnet };
}

async function checkDelete(db: DbOrTx, workspaceId: string, networkId: string) {
  const network = await getNetwork(db, workspaceId, networkId);
  const servers = await listResources(db, workspaceId, "server");
  const attached = attachedServers(network, servers);
  // Hetzner would detach the servers in the background. Orbit asks for it on purpose instead.
  if (attached.length > 0) {
    throw refuse(
      `Network "${network.name}" still has ${attached.length} ${attached.length === 1 ? "server" : "servers"}: ${attached.map((entry) => `"${entry.server.name}"`).join(", ")}. Detach them first.`,
    );
  }
  return network;
}

async function refreshNetwork(
  db: DbOrTx,
  provider: Awaited<ReturnType<typeof getResourceProvider>>,
  network: NetworkRow,
) {
  const fresh = await provider.getNetwork(Number(network.hetznerId));
  if (fresh)
    await updateResourceData(db, {
      id: network.id,
      kind: "network",
      data: fresh,
    });
  return fresh;
}

function subject(network: { id: string; name: string } | null, label?: string) {
  return {
    type: "network" as const,
    id: network?.id ?? null,
    label: label ?? network?.name ?? "",
  };
}

// Tests pass deps with a fake Hetzner and a manual clock. The registry uses the default.
export function createNetworkOperations(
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

  const create = defineOperation({
    name: "network.create",
    description:
      "Creates a private network with a private IPv4 range (RFC 1918, e.g. 10.0.0.0/16) and a first subnet in one network zone. Servers in that zone can then join it. Free.",
    input: createNetworkInput,
    plan: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, input.name);
      const subnet = input.subnetIpRange ?? firstSubnet(input.ipRange);
      return {
        summary: `Create network "${input.name}"`,
        effects: [
          `Create private network "${input.name}" with range ${input.ipRange}`,
          `Add subnet ${subnet ?? input.ipRange} in ${input.networkZone}`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subject(null, input.name),
      };
    },
    execute: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, input.name);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const network = await callHetzner(
        "Orbit could not create the network.",
        () =>
          cloud.provider.createNetwork({
            name: cloud.toHetznerName(input.name),
            ipRange: input.ipRange,
            labels: cloud.labels,
            subnets: [
              {
                ipRange:
                  input.subnetIpRange ??
                  firstSubnet(input.ipRange) ??
                  undefined,
                networkZone: input.networkZone,
              },
            ],
          }),
      );
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "network",
        data: network,
        name: input.name,
      });
      return { id: row.id, name: row.name, ipRange: network.ipRange };
    },
  });

  const addSubnet = defineOperation({
    name: "network.addSubnet",
    description:
      "Adds a cloud subnet to a network in a network zone (eu-central, us-east, us-west or ap-southeast). The range must lie inside the network range and must not overlap other subnets. Free.",
    input: addSubnetInput,
    plan: async ({ db, workspace }, input) => {
      const network = await getNetwork(db, workspace.id, input.networkId);
      checkNewSubnet(network, input.ipRange);
      return {
        summary: `Add subnet ${input.ipRange} to network "${network.name}"`,
        effects: [
          `Add subnet ${input.ipRange} in ${input.networkZone} to network "${network.name}"`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subject(network),
      };
    },
    execute: async (ctx, input) => {
      const network = await getNetwork(
        ctx.db,
        ctx.workspace.id,
        input.networkId,
      );
      checkNewSubnet(network, input.ipRange);
      const cloud = await target(ctx.db, network);
      const action = await callHetzner("Orbit could not add the subnet.", () =>
        cloud.provider.addNetworkSubnet(Number(network.hetznerId), {
          ipRange: input.ipRange,
          networkZone: input.networkZone,
        }),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshNetwork(ctx.db, cloud.provider, network);
      return { id: network.id, ipRange: input.ipRange };
    },
  });

  const deleteSubnet = defineOperation({
    name: "network.deleteSubnet",
    description:
      "Deletes a subnet from a network. Orbit refuses while servers use IPs from the subnet. Detach them first.",
    input: deleteSubnetInput,
    plan: async ({ db, workspace }, input) => {
      const { network, subnet } = await checkDeleteSubnet(
        db,
        workspace.id,
        input,
      );
      return {
        summary: `Delete subnet ${input.ipRange} of network "${network.name}"`,
        effects: [
          `Delete subnet ${subnetLabel(subnet)} from network "${network.name}"`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subject(network),
      };
    },
    execute: async (ctx, input) => {
      const { network } = await checkDeleteSubnet(
        ctx.db,
        ctx.workspace.id,
        input,
      );
      const cloud = await target(ctx.db, network);
      const action = await callHetzner(
        "Orbit could not delete the subnet.",
        () =>
          cloud.provider.deleteNetworkSubnet(
            Number(network.hetznerId),
            input.ipRange,
          ),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshNetwork(ctx.db, cloud.provider, network);
      return { id: network.id, ipRange: input.ipRange };
    },
  });

  const attachServer = defineOperation({
    name: "network.attachServer",
    description:
      "Attaches a server to a private network. The network needs a subnet in the server's network zone. Pass ip for a fixed private IP, or Orbit picks a free one. Free.",
    input: attachServerInput,
    plan: async ({ db, workspace }, input) => {
      const { network, server, subnets } = await checkAttach(
        db,
        workspace.id,
        input,
      );
      const address = input.ip
        ? `private IP ${input.ip}`
        : `a free private IP from ${subnets.map((subnet) => subnet.ipRange).join(", ")}`;
      return {
        summary: `Attach server "${server.name}" to network "${network.name}"`,
        effects: [
          `Attach server "${server.name}" (${server.data.location}) to network "${network.name}" with ${address}`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subject(network),
      };
    },
    execute: async (ctx, input) => {
      const { network, server } = await checkAttach(
        ctx.db,
        ctx.workspace.id,
        input,
      );
      const cloud = await target(ctx.db, network);
      const action = await callHetzner(
        "Orbit could not attach the server.",
        () =>
          cloud.provider.attachServerToNetwork(Number(server.hetznerId), {
            networkId: Number(network.hetznerId),
            ip: input.ip,
          }),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshNetwork(ctx.db, cloud.provider, network);
      await refreshServer(ctx.db, cloud.provider, server);
      const fresh = await cloud.provider.getServer(Number(server.hetznerId));
      const privateIp =
        fresh?.privateNetworks.find(
          (net) => net.networkId === Number(network.hetznerId),
        )?.ip ?? null;
      return { id: network.id, serverId: server.id, privateIp };
    },
  });

  const detachServer = defineOperation({
    name: "network.detachServer",
    description:
      "Detaches a server from a private network. The server loses its private IP in that network and cannot reach other servers in it over the private network.",
    input: detachServerInput,
    plan: async ({ db, workspace }, input) => {
      const { network, server, privateIp } = await checkDetach(
        db,
        workspace.id,
        input,
      );
      return {
        summary: `Detach server "${server.name}" from network "${network.name}"`,
        effects: [
          `Detach server "${server.name}" from network "${network.name}"`,
          `The server loses private IP ${privateIp}. Traffic over this network stops.`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subject(network),
      };
    },
    execute: async (ctx, input) => {
      const { network, server } = await checkDetach(
        ctx.db,
        ctx.workspace.id,
        input,
      );
      const cloud = await target(ctx.db, network);
      const action = await callHetzner(
        "Orbit could not detach the server.",
        () =>
          cloud.provider.detachServerFromNetwork(
            Number(server.hetznerId),
            Number(network.hetznerId),
          ),
      );
      await finishActions(ctx, cloud, [action]);
      await refreshNetwork(ctx.db, cloud.provider, network);
      await refreshServer(ctx.db, cloud.provider, server);
      return { id: network.id, serverId: server.id };
    },
  });

  const rename = defineOperation({
    name: "network.rename",
    description: "Renames a private network. Free.",
    input: renameNetworkInput,
    plan: async ({ db, workspace }, input) => {
      const network = await getNetwork(db, workspace.id, input.networkId);
      await assertNewName(db, workspace.id, input.name, network.id);
      return {
        summary: `Rename network "${network.name}" to "${input.name}"`,
        effects: [`Rename network "${network.name}" to "${input.name}"`],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subject(network),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const network = await getNetwork(db, workspace.id, input.networkId);
      await assertNewName(db, workspace.id, input.name, network.id);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const provider = await getResourceProvider(db, network, deps);
      const updated = await callHetzner(
        "Orbit could not rename the network.",
        () =>
          provider.updateNetwork(Number(network.hetznerId), {
            name: cloud.toHetznerName(input.name),
          }),
      );
      await updateResourceData(db, {
        id: network.id,
        kind: "network",
        data: updated,
        name: input.name,
      });
      return { id: network.id, name: input.name };
    },
  });

  const remove = defineOperation({
    name: "network.delete",
    description:
      "Deletes a private network and its subnets. Orbit refuses while servers are attached. Detach them first.",
    input: deleteNetworkInput,
    plan: async ({ db, workspace }, input) => {
      const network = await checkDelete(db, workspace.id, input.networkId);
      return {
        summary: `Delete network "${network.name}"`,
        effects: [
          `Delete network "${network.name}" (${network.data.ipRange})`,
          ...network.data.subnets.map(
            (subnet) => `Delete subnet ${subnetLabel(subnet)}`,
          ),
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subject(network),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const network = await checkDelete(db, workspace.id, input.networkId);
      const provider = await getResourceProvider(db, network, deps);
      try {
        await provider.deleteNetwork(Number(network.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) {
          throw explainHetznerError(
            error,
            "Orbit could not delete the network.",
          );
        }
      }
      await markGone(db, network.id);
      return { id: network.id, name: network.name };
    },
  });

  return {
    create,
    addSubnet,
    deleteSubnet,
    attachServer,
    detachServer,
    rename,
    remove,
  };
}

export const networkOperations = createNetworkOperations();
