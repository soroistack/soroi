import { listWorkspacesForUser } from "~/features/workspaces/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

// Renaming, members and invites live in Soroi Account. Deploy only shows them.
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
});
