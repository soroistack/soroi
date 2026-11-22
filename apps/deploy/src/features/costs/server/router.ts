import { getCostOverview } from "~/features/costs/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const costsRouter = createTRPCRouter({
  overview: workspaceProcedure.query(({ ctx }) =>
    getCostOverview(ctx.db, {
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
    }),
  ),
});
