import { listWorkspaceLocations } from "~/features/locations/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const locationsRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listWorkspaceLocations(ctx.db, ctx.workspace.id),
  ),
});
