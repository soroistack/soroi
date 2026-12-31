import { TRPCError } from "@trpc/server";

// The person behind a call, from a session or Account's MCP relay token.
export type Actor = {
  userId: string;
  workspaceId: string;
  isAdmin: boolean;
};

/** Domains, keys, webhooks and the suppression list belong to owners and admins. */
export function requireAdmin(actor: Actor) {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only an owner or admin of the workspace can do this.",
    });
  }
}
