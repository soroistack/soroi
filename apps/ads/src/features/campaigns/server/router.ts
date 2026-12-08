import { z } from "zod/v4";
import { findAccount } from "~/features/accounts/server/service";
import { resultsOverview } from "~/features/campaigns/server/results";
import {
  campaignDetail,
  campaignTable,
} from "~/features/campaigns/server/service";
import { applyNow } from "~/features/changes/server/service";
import { RANGES } from "~/features/clock/range";
import { CAMPAIGN_STATUSES } from "~/features/platforms/platform";
import { adFromPost } from "~/features/posts-link/server/ad-draft";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const campaignRef = { accountId: z.uuid(), campaignId: z.string().min(1) };
// 1 to 100 000 a day, in cents.
const dailyBudget = z
  .number()
  .int()
  .min(100, "A daily budget is at least 1.")
  .max(10_000_000, "That is more than 100 000 a day.");

export const campaignsRouter = createTRPCRouter({
  table: memberProcedure
    .input(z.object({ range: z.enum(RANGES) }))
    .query(({ ctx, input }) =>
      campaignTable(ctx.db, ctx.workspace.id, input.range),
    ),

  results: memberProcedure
    .input(z.object({ range: z.enum(RANGES) }))
    .query(({ ctx, input }) =>
      resultsOverview(ctx.db, ctx.workspace.id, input.range),
    ),

  detail: memberProcedure
    .input(z.object(campaignRef))
    .query(({ ctx, input }) =>
      campaignDetail(
        ctx.db,
        ctx.workspace.id,
        input.accountId,
        input.campaignId,
      ),
    ),

  setBudget: memberProcedure
    .input(z.object({ ...campaignRef, dailyBudget }))
    .mutation(({ ctx, input }) =>
      applyNow(ctx.db, ctx.actor, {
        ...input,
        after: { kind: "budget", dailyBudget: input.dailyBudget },
      }),
    ),

  setStatus: memberProcedure
    .input(z.object({ ...campaignRef, status: z.enum(CAMPAIGN_STATUSES) }))
    .mutation(({ ctx, input }) =>
      applyNow(ctx.db, ctx.actor, {
        ...input,
        after: { kind: "status", status: input.status },
      }),
    ),

  createAd: memberProcedure
    .input(
      z.object({
        ...campaignRef,
        postId: z.uuid(),
        copyId: z.uuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const account = await findAccount(
        ctx.db,
        ctx.workspace.id,
        input.accountId,
      );
      const after = await adFromPost(ctx.db, account, input);
      return applyNow(ctx.db, ctx.actor, { ...input, after });
    }),
});
