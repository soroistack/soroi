import { TRPCError } from "@trpc/server";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import {
  listWorkspacesForUser,
  renameWorkspace,
} from "~/features/workspaces/server/service";
import {
  canManageWorkspace,
  renameWorkspaceSchema,
} from "~/features/workspaces/workspaces";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const workspacesRouter = createTRPCRouter({
  me: workspaceProcedure.query(async ({ ctx }) => ({
    current: {
      id: ctx.workspace.id,
      name: ctx.workspace.name,
      status: ctx.workspace.status,
      role: ctx.workspaceRole,
    },
    workspaces: await listWorkspacesForUser(ctx.db, ctx.user.id),
  })),

  rename: activeWorkspaceProcedure
    .input(renameWorkspaceSchema)
    .mutation(async ({ ctx, input }) => {
      if (!canManageWorkspace(ctx.workspaceRole)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only owners and admins can rename the workspace.",
        });
      }
      const workspace = await renameWorkspace(
        ctx.db,
        ctx.workspace.id,
        input.name,
      );
      if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });
      return workspace;
    }),
});
