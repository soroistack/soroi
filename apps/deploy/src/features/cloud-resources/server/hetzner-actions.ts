import type { CloudResourceKind } from "~/features/cloud-resources/cloud-resources";
import type { CloudDeps } from "~/features/cloud-resources/server/project-providers";
import type { ExecuteContext } from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import type { Action } from "~/providers/hetzner/actions";
import type { CloudProvider } from "~/providers/hetzner/capabilities";
import type { Clock } from "~/providers/hetzner/clock";
import type { Server } from "~/providers/hetzner/resources/servers";
import { TRPCError } from "@trpc/server";
import {
  findResourceByHetznerId,
  getResource,
  markGone,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import { isHetznerError } from "~/providers/hetzner/errors";

// Operations whose Hetzner actions take seconds take the cloud deps and an optional clock for tests.
export type NetworkingDeps = CloudDeps & { clock?: Clock };

// Records the actions for live progress, then waits until each one ends. A failed action throws.
export async function finishActions(
  ctx: Pick<ExecuteContext, "trackActions">,
  target: { projectId: string; provider: CloudProvider; clock?: Clock },
  actions: Action[],
) {
  if (actions.length === 0) return;
  await ctx.trackActions(
    target.projectId,
    actions.map((action) => ({ id: action.id, command: action.command })),
  );
  for (const action of actions) {
    const done = await target.provider.waitForAction(action.id, {
      clock: target.clock,
    });
    if (done.status === "error") {
      throw new TRPCError({
        code: "UNPROCESSABLE_CONTENT",
        message: `The change failed in the cloud: ${done.error?.message ?? done.command}. Try again.`,
      });
    }
  }
}

// Hetzner refuses some changes for reasons the user can fix, e.g. a server that must be off.
// Those become a TRPCError, so the user reads the reason. Other errors stay unexpected.
export function explainHetznerError(error: unknown, what: string): unknown {
  if (!isHetznerError(error) || error.cause.kind !== "api") return error;
  const { code, message } = error.cause;
  if (
    code === "conflict" ||
    code === "invalid_input" ||
    code === "locked" ||
    code === "uniqueness_error" ||
    code === "resource_unavailable" ||
    code === "protected" ||
    code === "unknown"
  ) {
    return new TRPCError({
      code: "CONFLICT",
      message: `${what} The cloud said: ${message}.`,
      cause: error,
    });
  }
  return error;
}

// Calls Hetzner and turns refusals the user can fix into readable errors.
export async function callHetzner<T>(what: string, call: () => Promise<T>) {
  try {
    return await call();
  } catch (error) {
    throw explainHetznerError(error, what);
  }
}

// Writes the server's current Hetzner state to its mirror row after a change to it.
export async function refreshServer(
  db: DbOrTx,
  provider: CloudProvider,
  server: { id: string; hetznerId: string },
) {
  const fresh = await provider.getServer(Number(server.hetznerId));
  if (fresh)
    await updateResourceData(db, {
      id: server.id,
      kind: "server",
      data: fresh,
    });
}

export function serverNotFound() {
  return new TRPCError({ code: "NOT_FOUND", message: "Server not found." });
}

// A server the workspace owns, in the same Hetzner project as the resource it joins.
export async function getOwnedServer(
  db: DbOrTx,
  workspaceId: string,
  serverId: string,
  projectId: string,
) {
  const server = await getResource(db, workspaceId, "server", serverId);
  if (!server || server.hetznerProjectId !== projectId) throw serverNotFound();
  return server;
}

type LinkedKind = Extract<
  CloudResourceKind,
  "network" | "firewall" | "volume" | "primary_ip" | "placement_group"
>;

function linksOf(server: Server): [LinkedKind, number][] {
  return [
    ...server.privateNetworks.map((net): [LinkedKind, number] => [
      "network",
      net.networkId,
    ]),
    ...server.firewallIds.map((id): [LinkedKind, number] => ["firewall", id]),
    ...server.volumeIds.map((id): [LinkedKind, number] => ["volume", id]),
    ...[server.primaryIpv4Id, server.primaryIpv6Id].flatMap(
      (id): [LinkedKind, number][] => (id === null ? [] : [["primary_ip", id]]),
    ),
    ...(server.placementGroupId === null
      ? []
      : [["placement_group", server.placementGroupId] as [LinkedKind, number]]),
  ];
}

async function fetchLinked(
  provider: CloudProvider,
  kind: LinkedKind,
  id: number,
) {
  switch (kind) {
    case "network":
      return provider.getNetwork(id);
    case "firewall":
      return provider.getFirewall(id);
    case "volume":
      return provider.getVolume(id);
    case "primary_ip":
      return provider.getPrimaryIp(id);
    case "placement_group":
      return provider.getPlacementGroup(id);
  }
}

// After a server is created, deleted or changed, the networks, firewalls, volumes, primary IPs
// and placement group it uses list it differently. Writes their current Hetzner state to the
// mirror, so their pages do not wait for the sync. Pass every known state of the server, so
// links it lost are refreshed too. Rows of other owners, e.g. the system firewall, stay as they are.
export async function refreshServerLinks(
  db: DbOrTx,
  provider: CloudProvider,
  target: { workspaceId: string; projectId: string; servers: Server[] },
) {
  const seen = new Set<string>();
  for (const server of target.servers) {
    for (const [kind, hetznerId] of linksOf(server)) {
      const key = `${kind}:${hetznerId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const row = await findResourceByHetznerId(db, {
        workspaceId: target.workspaceId,
        projectId: target.projectId,
        kind,
        hetznerId,
      });
      if (!row) continue;
      const fresh = await fetchLinked(provider, kind, hetznerId);
      if (fresh) {
        await updateResourceData(db, { id: row.id, kind, data: fresh });
      } else {
        await markGone(db, row.id);
      }
    }
  }
}
