import type { StripeGateway } from "~/features/billing/server/stripe";
import { TRPCError } from "@trpc/server";
import {
  setBusinessDetailsInput,
  setSpendCapInput,
} from "~/features/billing/billing";
import { formatCents } from "~/features/billing/format-money";
import {
  activateTestCard,
  cardMode,
  refreshCard,
  startCardSetup,
} from "~/features/billing/server/cards";
import {
  getBillingOverview,
  sellingPrices,
  setBusinessDetails,
  setSpendCap,
} from "~/features/billing/server/service";
import { stripeGatewayFromEnv } from "~/features/billing/server/stripe-gateway-from-env";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import { canManageWorkspace } from "~/features/workspaces/workspaces";
import { env } from "~/platform/env";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

const managerProcedure = activeWorkspaceProcedure.use(({ ctx, next }) => {
  if (!canManageWorkspace(ctx.workspaceRole)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can change billing.",
    });
  }
  return next();
});

function userActor(user: { id: string }) {
  return { type: "user" as const, id: user.id, label: null };
}

function requireGateway(gateway: StripeGateway | null) {
  if (!gateway) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Card payments are not set up on this Soroi Deploy server.",
    });
  }
  return gateway;
}

// getGateway is the seam for tests. It returns null when Stripe is not configured.
export function createBillingRouter(deps: {
  getGateway: () => StripeGateway | null;
}) {
  return createTRPCRouter({
    overview: workspaceProcedure.query(async ({ ctx }) => ({
      ...(await getBillingOverview(ctx.db, ctx.workspace.id)),
      canManage:
        canManageWorkspace(ctx.workspaceRole) &&
        ctx.workspace.status === "active",
      cardMode: cardMode(),
      stripePublishableKey: env.VITE_STRIPE_PUBLISHABLE_KEY,
    })),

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

    startCardSetup: managerProcedure.mutation(({ ctx }) =>
      startCardSetup(ctx.db, requireGateway(deps.getGateway()), {
        workspace: ctx.workspace,
        email: ctx.user.email,
      }),
    ),

    refreshCard: managerProcedure.mutation(async ({ ctx }) => {
      const billing = await refreshCard(
        ctx.db,
        requireGateway(deps.getGateway()),
        { workspace: ctx.workspace, actor: userActor(ctx.user) },
      );
      return { cardStatus: billing.cardStatus };
    }),

    addTestCard: managerProcedure.mutation(async ({ ctx }) => {
      const result = await activateTestCard(ctx.db, {
        workspace: ctx.workspace,
        actor: userActor(ctx.user),
      });
      if (!result.ok) throw new TRPCError({ code: "NOT_FOUND" });
      return { cardStatus: result.billing.cardStatus };
    }),

    setSpendCap: managerProcedure
      .input(setSpendCapInput)
      .mutation(async ({ ctx, input }) => {
        const result = await setSpendCap(ctx.db, {
          workspace: ctx.workspace,
          spendCapCents: input.spendCapCents,
          actor: userActor(ctx.user),
        });
        if (!result.ok) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `The cap can be at most ${formatCents(result.capCeilingCents)}. Ask support for a higher limit.`,
          });
        }
        return { spendCapCents: result.billing.spendCapCents };
      }),

    setBusinessDetails: managerProcedure
      .input(setBusinessDetailsInput)
      .mutation(async ({ ctx, input }) => {
        const result = await setBusinessDetails(ctx.db, deps.getGateway(), {
          workspace: ctx.workspace,
          companyName: input.companyName,
          vatId: input.vatId,
          actor: userActor(ctx.user),
        });
        if (!result.ok) {
          throw new TRPCError({ code: "BAD_REQUEST", message: result.message });
        }
        return { vatIdStatus: result.billing.vatIdStatus };
      }),
  });
}

export const billingRouter = createBillingRouter({
  getGateway: stripeGatewayFromEnv,
});
