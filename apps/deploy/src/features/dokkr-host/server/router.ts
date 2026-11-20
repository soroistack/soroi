import { isPlatformOwner } from "~/features/accounts/server/service";
import { getDokkrHost } from "~/features/dokkr-host/server/service";
import { createTRPCRouter, protectedProcedure } from "~/platform/trpc";

export const dokkrHostRouter = createTRPCRouter({
  status: protectedProcedure.query(({ ctx }) =>
    isPlatformOwner(ctx.user) ? getDokkrHost(ctx.db) : null,
  ),
});
