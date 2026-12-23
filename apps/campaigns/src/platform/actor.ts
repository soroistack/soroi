import { TRPCError } from "@trpc/server";

// The person behind a call.
export type Actor = {
  userId: string;
  workspaceId: string;
  isAdmin: boolean;
};

/** The connection to Soroi Send and the sender belong to owners and admins. */
export function requireAdmin(actor: Actor) {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only an owner or admin of the workspace can do this.",
    });
  }
}
