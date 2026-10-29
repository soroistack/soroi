import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { ExecuteContext } from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import type { Action } from "~/providers/hetzner/actions";
import type { CloudProvider } from "~/providers/hetzner/capabilities";
import type { Clock } from "~/providers/hetzner/clock";
import { TRPCError } from "@trpc/server";
import {
  getResource,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import { isHetznerError } from "~/providers/hetzner/errors";

// Operations of networks, firewalls and IPs take the cloud deps and an optional clock for tests.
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
