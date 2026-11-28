import type {
  BillingEvent,
  StripeGateway,
} from "~/features/billing/server/stripe";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { recordEvent } from "~/features/audit/server/service";
import { recordVatIdCheck } from "~/features/billing/server/business-details";
import { removeCard, saveCard } from "~/features/billing/server/cards";
import {
  findBillingPeriod,
  updateBillingPeriod,
} from "~/features/billing/server/invoicing";
import {
  isOneOffInvoice,
  markOneOffInvoicePaid,
} from "~/features/billing/server/one-off-charges";
import {
  toBillingEvent,
  verifyStripeEvent,
} from "~/features/billing/server/stripe";
import { recordStageChange } from "~/features/billing/server/unpaid-policy";
import {
  findBillingByCustomer,
  findBillingByPaymentMethod,
  updateWorkspaceBilling,
} from "~/features/billing/server/workspace-billing";
import { unpaidStage } from "~/features/billing/unpaid-stage";
import { getWorkspace } from "~/features/workspaces/server/service";

export const STRIPE_AUDIT_ACTOR = {
  type: "system" as const,
  id: null,
  label: "Stripe",
};

async function workspaceRef(db: DbOrTx, workspaceId: string) {
  const workspace = await getWorkspace(db, workspaceId);
  return { id: workspaceId, name: workspace?.name ?? workspaceId };
}

function periodIdOf(value: string | null) {
  return value && z.uuid().safeParse(value).success ? value : null;
}

// Applies one Stripe event. Every branch is safe to run twice, because Stripe retries deliveries.
export async function handleBillingEvent(
  db: DbOrTx,
  event: BillingEvent,
  deps: { gateway: StripeGateway | null; now?: Date },
) {
  const now = deps.now ?? new Date();
  switch (event.type) {
    case "card_setup_succeeded": {
      const billing = await findBillingByCustomer(db, event.customerId);
      if (!billing || !deps.gateway) return;
      const card = await deps.gateway.card(event.paymentMethodId);
      if (!card) return;
      await deps.gateway.makeDefaultCard(
        event.customerId,
        card.paymentMethodId,
      );
      await saveCard(db, {
        workspace: await workspaceRef(db, billing.workspaceId),
        card,
        actor: STRIPE_AUDIT_ACTOR,
      });
      return;
    }
    case "card_detached": {
      const billing = await findBillingByPaymentMethod(
        db,
        event.paymentMethodId,
      );
      if (!billing) return;
      await removeCard(db, {
        workspace: await workspaceRef(db, billing.workspaceId),
        actor: STRIPE_AUDIT_ACTOR,
      });
      return;
    }
    case "invoice_paid": {
      // One-off invoices (domains) do not touch the monthly payment state.
      if (event.oneOff || (await isOneOffInvoice(db, event.invoiceId))) {
        await markOneOffInvoicePaid(db, {
          stripeInvoiceId: event.invoiceId,
          hostedInvoiceUrl: event.hostedInvoiceUrl,
        });
        return;
      }
      const period = await findBillingPeriod(db, {
        stripeInvoiceId: event.invoiceId,
        billingPeriodId: periodIdOf(event.billingPeriodId),
      });
      if (period) {
        await updateBillingPeriod(db, period.id, {
          status: "paid",
          paidAt: now,
          stripeInvoiceId: event.invoiceId,
          hostedInvoiceUrl: event.hostedInvoiceUrl ?? period.hostedInvoiceUrl,
        });
      }
      const billing = event.customerId
        ? await findBillingByCustomer(db, event.customerId)
        : null;
      if (!billing) return;
      await updateWorkspaceBilling(db, billing.workspaceId, {
        paymentState: "ok",
        pastDueSince: null,
        unpaidStage: "none",
        cardStatus:
          billing.cardStatus === "failed" ? "active" : billing.cardStatus,
      });
      if (billing.unpaidStage !== "none") {
        await recordStageChange(db, {
          workspaceId: billing.workspaceId,
          from: billing.unpaidStage,
          to: "none",
        });
      }
      if (period?.status !== "paid") {
        await recordEvent(db, {
          workspaceId: billing.workspaceId,
          actor: STRIPE_AUDIT_ACTOR,
          type: "billing.invoice_paid",
          subject: {
            type: "invoice",
            id: event.invoiceId,
            label: period ? `Invoice for ${period.month}` : "Invoice",
          },
          details: { totalCents: period?.totalCents ?? null },
        });
      }
      return;
    }
    case "invoice_payment_failed": {
      // A declined one-off payment fails its own order. It must not start the unpaid-invoice
      // policy, which powers off servers.
      if (event.oneOff || (await isOneOffInvoice(db, event.invoiceId))) return;
      const period = await findBillingPeriod(db, {
        stripeInvoiceId: event.invoiceId,
        billingPeriodId: periodIdOf(event.billingPeriodId),
      });
      if (period && period.status !== "paid") {
        await updateBillingPeriod(db, period.id, {
          status: "failed",
          stripeInvoiceId: event.invoiceId,
        });
      }
      const billing = event.customerId
        ? await findBillingByCustomer(db, event.customerId)
        : null;
      if (!billing) return;
      const pastDueSince = billing.pastDueSince ?? now;
      const stage = unpaidStage(pastDueSince, now);
      await updateWorkspaceBilling(db, billing.workspaceId, {
        paymentState:
          billing.paymentState === "suspended" ? "suspended" : "past_due",
        pastDueSince,
        cardStatus: "failed",
        unpaidStage: stage,
      });
      await recordEvent(db, {
        workspaceId: billing.workspaceId,
        actor: STRIPE_AUDIT_ACTOR,
        type: "billing.invoice_failed",
        subject: {
          type: "invoice",
          id: event.invoiceId,
          label: period ? `Invoice for ${period.month}` : "Invoice",
        },
        details: { totalCents: period?.totalCents ?? null },
      });
      if (stage !== billing.unpaidStage) {
        await recordStageChange(db, {
          workspaceId: billing.workspaceId,
          from: billing.unpaidStage,
          to: stage,
        });
      }
      return;
    }
    case "vat_id_checked": {
      const billing = await findBillingByCustomer(db, event.customerId);
      if (!billing) return;
      await recordVatIdCheck(db, {
        billing,
        vatId: event.vatId,
        status: event.status,
      });
      return;
    }
  }
}

export type WebhookResult =
  | { status: 200; handled: boolean }
  | { status: 400; error: string }
  | { status: 503; error: string };

// Verifies the signature on the raw body, then applies the event.
export async function handleStripeWebhook(
  db: DbOrTx,
  input: { rawBody: string; signature: string | null },
  deps: { secret: string; gateway: StripeGateway | null; now?: Date },
): Promise<WebhookResult> {
  if (!deps.secret) {
    return { status: 503, error: "Stripe webhooks are not configured." };
  }
  const verified = await verifyStripeEvent(
    input.rawBody,
    input.signature,
    deps.secret,
  );
  if (!verified.ok) return { status: 400, error: "Invalid signature." };
  const event = toBillingEvent(verified.event);
  if (!event) return { status: 200, handled: false };
  await handleBillingEvent(db, event, deps);
  return { status: 200, handled: true };
}
