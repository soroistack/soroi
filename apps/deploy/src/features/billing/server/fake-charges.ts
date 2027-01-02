import { randomUUID } from "node:crypto";
import type {
  ChargeGateway,
  InvoicePaymentStatus,
  OneOffInvoice,
  OneOffInvoiceRequest,
} from "~/features/billing/server/stripe";

interface FakeInvoice {
  id: string;
  request: OneOffInvoiceRequest;
  status: InvoicePaymentStatus;
  taxCents: number;
  // The off-session flag of the last payment attempt.
  offSession: boolean;
  creditNoteId: string | null;
}

// Estonian VAT. The fake "Stripe Tax" adds it to every invoice.
const FAKE_VAT_PCT = 24;

// One-off invoices without Stripe: for tests, and for development with the test card.
// Tests make the bank ask for 3-D Secure with requireAuthentication, decline with declineNext,
// and drop the billing address with requireTaxLocation.
export function createFakeChargeGateway() {
  const prefix = randomUUID().slice(0, 8);
  const invoices = new Map<string, FakeInvoice>();
  const byKey = new Map<string, string>();
  const payKeys = new Map<string, InvoicePaymentStatus>();
  const creditNotes: { invoiceId: string; refundedCents: number }[] = [];
  const state = {
    requireAuthentication: false,
    declineNext: false,
    failCredit: false,
    missingTaxLocation: false,
  };

  function result(invoice: FakeInvoice): OneOffInvoice {
    const total = invoice.request.amountCents + invoice.taxCents;
    const offSessionAuth =
      invoice.status === "requires_action" && invoice.offSession;
    return {
      id: invoice.id,
      status: invoice.status,
      hostedInvoiceUrl: null,
      subtotalCents: invoice.request.amountCents,
      taxCents: invoice.taxCents,
      totalCents: total,
      clientSecret:
        invoice.status === "requires_action" && !invoice.offSession
          ? `${invoice.id}_secret`
          : null,
      failureMessage: offSessionAuth
        ? "Your bank wants to confirm this payment. Make the purchase in Soroi Deploy, where you can confirm it."
        : invoice.status === "failed"
          ? "The card was declined."
          : null,
    };
  }

  function find(id: string) {
    const invoice = invoices.get(id);
    if (!invoice) throw new Error(`No fake invoice ${id}.`);
    return invoice;
  }

  const gateway: ChargeGateway = {
    createOneOffInvoice: (request) => {
      if (state.missingTaxLocation) {
        return Promise.resolve({
          ok: false,
          reason: "tax_location",
          message:
            "Soroi Deploy needs your billing address to add VAT. Add your card again in Billing with its address.",
        });
      }
      const known = byKey.get(request.idempotencyKey);
      if (known)
        return Promise.resolve({ ok: true, invoice: result(find(known)) });
      // Unique across gateways: invoice IDs are unique in the database too.
      const id = `in_fake_${prefix}_${invoices.size + 1}`;
      const invoice: FakeInvoice = {
        id,
        request,
        status: "unpaid",
        taxCents: Math.round((request.amountCents * FAKE_VAT_PCT) / 100),
        offSession: false,
        creditNoteId: null,
      };
      invoices.set(id, invoice);
      byKey.set(request.idempotencyKey, id);
      return Promise.resolve({ ok: true, invoice: result(invoice) });
    },
    payInvoice: (request) => {
      const invoice = find(request.invoiceId);
      const replay = payKeys.get(request.idempotencyKey);
      if (replay !== undefined || invoice.status === "succeeded") {
        return Promise.resolve(result(invoice));
      }
      if (invoice.status === "void") {
        return Promise.reject(new Error("Fake: the invoice is void."));
      }
      invoice.offSession = request.offSession;
      if (state.declineNext) {
        state.declineNext = false;
        invoice.status = "failed";
      } else if (state.requireAuthentication) {
        invoice.status = "requires_action";
      } else {
        invoice.status = "succeeded";
      }
      payKeys.set(request.idempotencyKey, invoice.status);
      return Promise.resolve(result(invoice));
    },
    getInvoice: (id) => Promise.resolve(result(find(id))),
    invoiceDocument: (id) => {
      const invoice = find(id);
      const { amountCents, description } = invoice.request;
      const paid = invoice.status === "succeeded";
      const today = new Date().toISOString();
      return Promise.resolve({
        number: `TEST-${id.slice("in_fake_".length)}`,
        issuedAt: today,
        paidAt: paid ? today : null,
        status: paid ? "paid" : invoice.status === "void" ? "void" : "open",
        seller: { name: "Test seller", vatId: null },
        buyer: { name: "Test customer", address: [], vatId: null },
        lines: [{ description, netCents: amountCents }],
        netCents: amountCents,
        taxes: [{ percent: FAKE_VAT_PCT, cents: invoice.taxCents }],
        reverseCharge: false,
        totalCents: amountCents + invoice.taxCents,
        payUrl: null,
      });
    },
    voidInvoice: (id) => {
      const invoice = find(id);
      if (invoice.status !== "succeeded") invoice.status = "void";
      return Promise.resolve(result(invoice));
    },
    creditInvoice: ({ invoiceId }) => {
      if (state.failCredit) {
        state.failCredit = false;
        return Promise.reject(new Error("Fake credit note failed."));
      }
      const invoice = find(invoiceId);
      if (invoice.status !== "succeeded") {
        return Promise.reject(new Error("Fake: the invoice is not paid."));
      }
      const refundedCents = invoice.request.amountCents + invoice.taxCents;
      if (!invoice.creditNoteId) {
        invoice.creditNoteId = `cn_${invoiceId}`;
        creditNotes.push({ invoiceId, refundedCents });
      }
      return Promise.resolve({
        creditNoteId: invoice.creditNoteId,
        refundedCents,
      });
    },
  };

  return {
    gateway,
    invoices,
    creditNotes,
    // What the browser does after 3-D Secure: the payment goes through.
    completeAuthentication: (id: string) => {
      const invoice = find(id);
      if (invoice.status === "requires_action") invoice.status = "succeeded";
    },
    paid: () =>
      [...invoices.values()].filter(
        (invoice) => invoice.status === "succeeded",
      ),
    setRequireAuthentication: (on: boolean) => {
      state.requireAuthentication = on;
    },
    setMissingTaxLocation: (on: boolean) => {
      state.missingTaxLocation = on;
    },
    declineNext: () => {
      state.declineNext = true;
    },
    failNextRefund: () => {
      state.failCredit = true;
    },
  };
}

export type FakeChargeGateway = ReturnType<typeof createFakeChargeGateway>;
