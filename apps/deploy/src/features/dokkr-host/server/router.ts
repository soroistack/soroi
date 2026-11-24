import { isPlatformOwner } from "~/features/accounts/server/service";
import { getDokkrApp } from "~/features/dokkr-host/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const dokkrHostRouter = createTRPCRouter({
  app: workspaceProcedure.query(({ ctx }) =>
    isPlatformOwner(ctx.user) ? getDokkrApp(ctx.db, ctx.workspace.id) : null,
  ),
});
