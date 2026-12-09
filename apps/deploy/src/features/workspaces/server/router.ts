import {
  listSoroiWorkspaces,
  listWorkspacesForUser,
} from "~/features/workspaces/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

// Renaming, members and invites live in Soroi Account. Deploy only shows them.
export const workspacesRouter = createTRPCRouter({
  me: workspaceProcedure.query(async ({ ctx }) => {
    const [workspaces, soroiWorkspaces] = await Promise.all([
      listWorkspacesForUser(ctx.db, ctx.user.id),
      listSoroiWorkspaces(ctx.db, ctx.user.id),
    ]);
    return {
      current: {
        id: ctx.workspace.id,
        name: ctx.workspace.name,
        status: ctx.workspace.status,
        role: ctx.workspaceRole,
      },
      workspaces,
      soroiWorkspaces,
    };
  }),
});
