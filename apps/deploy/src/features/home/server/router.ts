import { getSetupOverview } from "~/features/home/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const homeRouter = createTRPCRouter({
  setup: workspaceProcedure.query(({ ctx }) =>
    getSetupOverview(ctx.db, ctx.workspace.id),
  ),
});
