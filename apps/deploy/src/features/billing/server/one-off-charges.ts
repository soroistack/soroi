import type { OneOffInvoiceStatus } from "~/features/billing/billing";
import type {
  ChargeGateway,
  OneOffInvoice as GatewayInvoice,
} from "~/features/billing/server/stripe";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq } from "drizzle-orm";
import { OneOffInvoice } from "~/features/billing/server/schema";
import { getWorkspaceBilling } from "~/features/billing/server/workspace-billing";

export type OneOffChargeOutcome =
  | { ok: true; invoice: GatewayInvoice }
  | {
      ok: false;
      reason:
        | "no_card"
        | "no_billing_address"
        | "declined"
        | "needs_authentication";
      message: string;
      invoice: GatewayInvoice | null;
    };

function rowStatus(invoice: GatewayInvoice): OneOffInvoiceStatus {
  if (invoice.status === "succeeded") return "paid";
  if (invoice.status === "void") return "void";
  return "open";
}

// Keeps Dokkr's copy of the invoice for the Billing page. A refunded invoice stays refunded.
async function syncInvoiceRow(
  db: DbOrTx,
  input: { workspaceId: string; description: string; invoice: GatewayInvoice },
) {
  const { invoice } = input;
  const status = rowStatus(invoice);
  const values = {
    amountCents: invoice.subtotalCents,
    taxCents: invoice.taxCents,
    totalCents: invoice.totalCents,
    hostedInvoiceUrl: invoice.hostedInvoiceUrl,
    ...(status === "paid" ? { paidAt: new Date() } : {}),
  };
  const [inserted] = await db
    .insert(OneOffInvoice)
    .values({
      workspaceId: input.workspaceId,
      stripeInvoiceId: invoice.id,
      description: input.description,
      status,
      ...values,
    })
    .onConflictDoNothing({ target: OneOffInvoice.stripeInvoiceId })
    .returning({ id: OneOffInvoice.id });
  if (inserted) return;
  const [current] = await db
    .select({ status: OneOffInvoice.status })
    .from(OneOffInvoice)
    .where(
      and(
        eq(OneOffInvoice.stripeInvoiceId, invoice.id),
        eq(OneOffInvoice.workspaceId, input.workspaceId),
      ),
    );
  if (!current || current.status === "refunded") return;
  // A paid invoice stays paid, whatever a stale read says.
  const next = current.status === "paid" ? "paid" : status;
  await db
    .update(OneOffInvoice)
    .set({ ...values, status: next })
    .where(
      and(
        eq(OneOffInvoice.stripeInvoiceId, invoice.id),
        eq(OneOffInvoice.workspaceId, input.workspaceId),
      ),
    );
}

// Invoices the workspace once, outside the monthly invoice, and pays it with the saved card.
// Stripe Tax adds VAT from the customer's address. The same key returns the same invoice and
// payment. Off session, a payment that does not go through voids the invoice: nothing is charged
// and nothing stays open.
export async function chargeOneOffInvoice(
  db: DbOrTx,
  gateway: ChargeGateway,
  input: {
    workspaceId: string;
    // The invoice line, e.g. "launchdokkr.dev — registration, 1 year".
    description: string;
    // Excl. VAT.
    amountCents: number;
    metadata: Record<string, string>;
    idempotencyKey: string;
    // An earlier invoice of the same order to pay again. A void one is replaced.
    invoiceId: string | null;
    session: "on_session" | "off_session";
  },
): Promise<OneOffChargeOutcome> {
  const billing = await getWorkspaceBilling(db, input.workspaceId);
  const paymentMethodId = billing.stripePaymentMethodId;
  if (billing.cardStatus !== "active" || !paymentMethodId) {
    return {
      ok: false,
      reason: "no_card",
      message: "Add a card in Billing first.",
      invoice: null,
    };
  }
  const offSession = input.session === "off_session";
  let invoice = input.invoiceId
    ? await gateway.getInvoice(input.invoiceId)
    : null;
  if (invoice?.status === "void") invoice = null;
  if (!invoice) {
    const created = await gateway.createOneOffInvoice({
      // A new card may bring a new billing address, so it gets a new invoice key.
      idempotencyKey: `${input.idempotencyKey}:${paymentMethodId}`,
      // The development test card has no Stripe customer.
      customerId: billing.stripeCustomerId ?? `test-${input.workspaceId}`,
      currency: "eur",
      description: input.description,
      amountCents: input.amountCents,
      metadata: { ...input.metadata, workspaceId: input.workspaceId },
    });
    if (!created.ok) {
      return {
        ok: false,
        reason: "no_billing_address",
        message: created.message,
        invoice: null,
      };
    }
    invoice = created.invoice;
  }
  // A reused key returns the old invoice. A void one can never be paid.
  if (invoice.status === "void") {
    return {
      ok: false,
      reason: "declined",
      message: "This payment was canceled. Plan it again.",
      invoice,
    };
  }
  const record = (current: GatewayInvoice) =>
    syncInvoiceRow(db, {
      workspaceId: input.workspaceId,
      description: input.description,
      invoice: current,
    });
  await record(invoice);

  const waitsForBrowser = invoice.status === "requires_action" && !offSession;
  if (invoice.status !== "succeeded" && !waitsForBrowser) {
    invoice = await gateway.payInvoice({
      invoiceId: invoice.id,
      paymentMethodId,
      offSession,
      idempotencyKey: `${input.idempotencyKey}:pay:${input.session}:${paymentMethodId}`,
    });
    await record(invoice);
  }
  if (invoice.status === "succeeded") return { ok: true, invoice };

  if (offSession) {
    const failed = invoice;
    try {
      const voided = await gateway.voidInvoice(failed.id);
      await record(voided);
      // A payment can land between the attempt and the void.
      if (voided.status === "succeeded") return { ok: true, invoice: voided };
    } catch (error) {
      console.warn(`Soroi Deploy could not void invoice ${failed.id}`, error);
    }
    return failedOutcome(failed);
  }
  return failedOutcome(invoice);
}

function failedOutcome(invoice: GatewayInvoice): OneOffChargeOutcome {
  if (invoice.status === "requires_action") {
    return {
      ok: false,
      reason: "needs_authentication",
      message:
        invoice.failureMessage ??
        "Your bank wants to confirm this payment. Confirm it in the window that opens.",
      invoice,
    };
  }
  return {
    ok: false,
    reason: "declined",
    message:
      invoice.status === "processing"
        ? "The payment is still processing. Try again in a minute."
        : (invoice.failureMessage ?? "The card was declined."),
    invoice,
  };
}

// Voids an invoice that will not be paid, e.g. after the person left 3-D Secure. A paid one comes
// back unchanged: the caller refunds it instead.
export async function voidOneOffInvoice(
  db: DbOrTx,
  gateway: ChargeGateway,
  input: { workspaceId: string; invoiceId: string; description: string },
) {
  let invoice = await gateway.getInvoice(input.invoiceId);
  if (invoice.status !== "succeeded" && invoice.status !== "void") {
    invoice = await gateway.voidInvoice(input.invoiceId);
  }
  await syncInvoiceRow(db, { ...input, invoice });
  return invoice;
}

// Gives a paid invoice back with a credit note. Stripe refunds the card payment, and the credit
// note cancels the invoice's VAT in the tax records. A plain refund would leave the VAT standing.
export async function refundOneOffInvoice(
  db: DbOrTx,
  gateway: ChargeGateway,
  input: {
    invoiceId: string;
    idempotencyKey: string;
    metadata: Record<string, string>;
  },
) {
  const credited = await gateway.creditInvoice(input);
  await db
    .update(OneOffInvoice)
    .set({ status: "refunded", creditNoteId: credited.creditNoteId })
    .where(eq(OneOffInvoice.stripeInvoiceId, input.invoiceId));
  return credited;
}

// The Stripe webhook saw the invoice paid, e.g. after 3-D Secure in the browser.
export async function markOneOffInvoicePaid(
  db: DbOrTx,
  input: { stripeInvoiceId: string; hostedInvoiceUrl: string | null },
) {
  const [row] = await db
    .update(OneOffInvoice)
    .set({
      status: "paid",
      paidAt: new Date(),
      ...(input.hostedInvoiceUrl
        ? { hostedInvoiceUrl: input.hostedInvoiceUrl }
        : {}),
    })
    .where(
      and(
        eq(OneOffInvoice.stripeInvoiceId, input.stripeInvoiceId),
        eq(OneOffInvoice.status, "open"),
      ),
    )
    .returning({ id: OneOffInvoice.id });
  return row !== undefined;
}

export async function isOneOffInvoice(db: DbOrTx, stripeInvoiceId: string) {
  const [row] = await db
    .select({ id: OneOffInvoice.id })
    .from(OneOffInvoice)
    .where(eq(OneOffInvoice.stripeInvoiceId, stripeInvoiceId));
  return row !== undefined;
}

export async function listOneOffInvoices(
  db: DbOrTx,
  workspaceId: string,
  limit = 100,
) {
  return db
    .select({
      id: OneOffInvoice.id,
      description: OneOffInvoice.description,
      status: OneOffInvoice.status,
      amountCents: OneOffInvoice.amountCents,
      taxCents: OneOffInvoice.taxCents,
      totalCents: OneOffInvoice.totalCents,
      hostedInvoiceUrl: OneOffInvoice.hostedInvoiceUrl,
      createdAt: OneOffInvoice.createdAt,
    })
    .from(OneOffInvoice)
    .where(eq(OneOffInvoice.workspaceId, workspaceId))
    .orderBy(desc(OneOffInvoice.createdAt))
    .limit(limit);
}
