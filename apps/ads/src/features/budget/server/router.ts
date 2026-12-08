import { z } from "zod/v4";
import {
  budgetOf,
  monthOverview,
  saveBudget,
} from "~/features/budget/server/service";
import { CURRENCIES } from "~/features/money/money";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const amount = z.number().int().min(0).max(1_000_000_000);

export const budgetRouter = createTRPCRouter({
  month: memberProcedure.query(({ ctx }) =>
    monthOverview(ctx.db, ctx.workspace.id),
  ),

  get: memberProcedure.query(({ ctx }) => budgetOf(ctx.db, ctx.workspace.id)),

  save: memberProcedure
    .input(
      z.object({ currency: z.enum(CURRENCIES), google: amount, meta: amount }),
    )
    .mutation(({ ctx, input }) =>
      saveBudget(ctx.db, ctx.workspace.id, ctx.actor.userId, input),
    ),
});
