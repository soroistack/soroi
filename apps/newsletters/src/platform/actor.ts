import { TRPCError } from "@trpc/server";

export type Actor = {
  userId: string;
  workspaceId: string;
  isAdmin: boolean;
};

export function requireAdmin(actor: Actor) {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only an owner or admin of the workspace can do this.",
    });
  }
}
