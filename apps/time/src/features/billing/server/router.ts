import { z } from "zod/v4";
import { MAX_MIN_MINUTES, ROUND_STEPS } from "~/features/billing/billing";
import {
  getBillingRule,
  getFixRule,
  setBillingRule,
} from "~/features/billing/server/service";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

export const ruleSchema = z.object({
  minMinutes: z
    .number()
    .int()
    .min(0)
    .max(MAX_MIN_MINUTES, `At most ${MAX_MIN_MINUTES} minutes.`),
  roundMinutes: z
    .number()
    .int()
    .refine(
      (value) => (ROUND_STEPS as readonly number[]).includes(value),
      "Pick a step from the list.",
    ),
});

export const billingRouter = createTRPCRouter({
  rule: adminProcedure.query(({ ctx }) =>
    getBillingRule(ctx.db, ctx.actor.workspaceId),
  ),

  setRule: adminProcedure
    .input(ruleSchema)
    .mutation(({ ctx, input }) => setBillingRule(ctx.db, ctx.actor, input)),

  fixRule: memberProcedure.query(({ ctx }) => getFixRule(ctx.db, ctx.actor)),
});
