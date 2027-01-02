import { z } from "zod/v4";
import { applyNow } from "~/features/changes/server/service";
import { boostChange, listPages } from "~/features/pages/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const boostInput = {
  accountId: z.uuid(),
  postId: z.uuid(),
  dailyBudget: z
    .number()
    .int()
    .min(100, "A daily budget is at least 1.")
    .max(10_000_000, "That is more than 100 000 a day."),
  days: z.number().int().min(1).max(90),
};

export const pagesRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listPages(ctx.db, ctx.workspace.id)),

  boost: memberProcedure
    .input(z.object(boostInput))
    .mutation(async ({ ctx, input }) =>
      applyNow(
        ctx.db,
        ctx.actor,
        await boostChange(ctx.db, ctx.workspace.id, input),
      ),
    ),
});
