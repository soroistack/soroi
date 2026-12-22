import { z } from "zod/v4";
import {
  addSuppression,
  listSuppressions,
  removeSuppression,
} from "~/features/suppressions/server/service";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

export const suppressionsRouter = createTRPCRouter({
  list: memberProcedure
    .input(z.object({ query: z.string().max(200).optional() }))
    .query(({ ctx, input }) =>
      listSuppressions(ctx.db, ctx.actor, input.query),
    ),
  add: adminProcedure
    .input(z.object({ address: z.string().max(320) }))
    .mutation(({ ctx, input }) =>
      addSuppression(ctx.db, ctx.actor, input.address),
    ),
  remove: adminProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) =>
      removeSuppression(ctx.db, ctx.actor, input.id),
    ),
});
