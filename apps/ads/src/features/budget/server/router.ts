import { z } from "zod/v4";
import {
  budgetOf,
  monthOverview,
  saveBudget,
  saveResultName,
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

  saveResultName: memberProcedure
    .input(
      z.object({
        resultName: z
          .string()
          .trim()
          .toLowerCase()
          .min(1, "Name what counts as a result.")
          .max(30),
      }),
    )
    .mutation(({ ctx, input }) =>
      saveResultName(
        ctx.db,
        ctx.workspace.id,
        ctx.actor.userId,
        input.resultName,
      ),
    ),
});
