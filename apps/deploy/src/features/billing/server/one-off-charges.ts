import type {
  ChargeGateway,
  ChargeRequest,
  ChargeResult,
} from "~/features/billing/server/stripe";
import type { DbOrTx } from "~/platform/db";
import { getWorkspaceBilling } from "~/features/billing/server/workspace-billing";

export type CardChargeOutcome =
  | { ok: true; charge: ChargeResult }
  | {
      ok: false;
      reason: "no_card" | "declined" | "needs_authentication";
      message: string;
      charge: ChargeResult | null;
    };

// Charges or authorizes the workspace's saved card once, outside the monthly invoice.
// The same idempotency key returns the same PaymentIntent.
export async function chargeWorkspaceCard(
  db: DbOrTx,
  gateway: ChargeGateway,
  input: Omit<ChargeRequest, "customerId" | "paymentMethodId" | "currency"> & {
    workspaceId: string;
  },
): Promise<CardChargeOutcome> {
  const billing = await getWorkspaceBilling(db, input.workspaceId);
  const paymentMethodId = billing.stripePaymentMethodId;
  if (billing.cardStatus !== "active" || !paymentMethodId) {
    return {
      ok: false,
      reason: "no_card",
      message: "Add a card in Billing first.",
      charge: null,
    };
  }
  const { workspaceId, ...request } = input;
  const charge = await gateway.chargeOnce({
    ...request,
    // A new card gets a new PaymentIntent. The old key would replay the old card's decline.
    idempotencyKey: `${request.idempotencyKey}:${paymentMethodId}`,
    // The development test card has no Stripe customer.
    customerId: billing.stripeCustomerId ?? `test-${workspaceId}`,
    paymentMethodId,
    currency: "eur",
    metadata: { ...request.metadata, workspaceId },
  });
  if (charge.status === "succeeded" || charge.status === "requires_capture") {
    return { ok: true, charge };
  }
  if (charge.status === "requires_action") {
    return {
      ok: false,
      reason: "needs_authentication",
      message:
        charge.failureMessage ??
        "Your bank wants to confirm this payment. Confirm it in the window that opens.",
      charge,
    };
  }
  return {
    ok: false,
    reason: "declined",
    message: charge.failureMessage ?? "The card was declined.",
    charge,
  };
}
