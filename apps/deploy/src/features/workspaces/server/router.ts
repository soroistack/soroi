import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import {
  listSoroiWorkspaces,
  listWorkspacesForUser,
  setApprovalLevel,
} from "~/features/workspaces/server/service";
import {
  APPROVAL_LEVELS,
  canSetApprovalLevel,
} from "~/features/workspaces/workspaces";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

// Renaming, members and invites live in Soroi Account. Deploy only shows them.
export const workspacesRouter = createTRPCRouter({
  me: workspaceProcedure.query(async ({ ctx }) => {
    const [workspaces, soroiWorkspaces] = await Promise.all([
      listWorkspacesForUser(ctx.db, ctx.user.id),
      listSoroiWorkspaces(ctx.db, ctx.user.id),
    ]);
    return {
      userId: ctx.user.id,
      current: {
        id: ctx.workspace.id,
        name: ctx.workspace.name,
        status: ctx.workspace.status,
        role: ctx.workspaceRole,
        approvalLevel: ctx.workspace.approvalLevel,
      },
      workspaces,
      soroiWorkspaces,
    };
  }),

  setApprovalLevel: activeWorkspaceProcedure
    .input(z.object({ level: z.enum(APPROVAL_LEVELS) }))
    .mutation(async ({ ctx, input }) => {
      if (!canSetApprovalLevel(ctx.workspaceRole)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the workspace owner can change approvals.",
        });
      }
      await setApprovalLevel(ctx.db, {
        workspace: ctx.workspace,
        level: input.level,
        actor: {
          type: "user",
          id: ctx.user.id,
          label: ctx.user.name,
        },
      });
      return { level: input.level };
    }),
});
