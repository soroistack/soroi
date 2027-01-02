import { TRPCError } from "@trpc/server";
import { setSpendCapInput } from "~/features/billing/billing";
import { formatCents } from "~/features/billing/format-money";
import { sellingPrices, setSpendCap } from "~/features/billing/server/service";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const billingRouter = createTRPCRouter({
  // Selling prices excl. VAT for the create-server wizard.
  pricing: workspaceProcedure.query(async () => {
    try {
      return await sellingPrices();
    } catch (error) {
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "Prices are unavailable right now. Try again in a minute.",
        cause: error,
      });
    }
  }),

  setSpendCap: activeWorkspaceProcedure
    .input(setSpendCapInput)
    .mutation(async ({ ctx, input }) => {
      const result = await setSpendCap(ctx.db, {
        workspace: ctx.workspace,
        spendCapCents: input.spendCapCents,
        actor: { type: "user", id: ctx.user.id, label: null },
      });
      if (!result.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `The cap can be at most ${formatCents(result.capCeilingCents)}. Ask support for a higher limit.`,
        });
      }
      return { spendCapCents: result.billing.spendCapCents };
    }),
});
