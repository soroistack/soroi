import { randomUUID } from "node:crypto";
import type {
  InvoiceLine,
  InvoicePayment,
  StripeGateway,
  StripeInvoice,
} from "~/features/billing/server/stripe";
import { SELLER } from "~/features/billing/seller";

const FAKE_VAT_PERCENT = 24;

type FakeInvoice = {
  customerId: string;
  lines: InvoiceLine[];
  final: boolean;
  chargesItself: boolean;
  payment: InvoicePayment;
  refunded: boolean;
};

export function createFakeStripe() {
  const invoices = new Map<string, FakeInvoice>();
  const companies: {
    customerId: string;
    name: string;
    vatId: string | null;
  }[] = [];
  const next = {
    payment: "succeeded" as InvoicePayment,
    hasBillingAddress: true,
    refuseVatId: false,
    failFinalize: false,
  };

  function find(id: string) {
    const invoice = invoices.get(id);
    if (!invoice) throw new Error(`No fake invoice ${id}.`);
    return invoice;
  }

  function amounts(invoice: FakeInvoice) {
    const netCents = invoice.lines.reduce(
      (sum, line) => sum + line.netCents,
      0,
    );
    const taxCents = Math.round((netCents * FAKE_VAT_PERCENT) / 100);
    return { netCents, taxCents, totalCents: netCents + taxCents };
  }

  function read(id: string): StripeInvoice {
    const invoice = find(id);
    return {
      id,
      payment: invoice.payment,
      ...amounts(invoice),
      clientSecret:
        invoice.payment === "requires_action" ? `${id}_secret` : null,
      failureMessage:
        invoice.payment === "failed" ? "The card was declined." : null,
    };
  }

  const gateway: StripeGateway = {
    createCustomer: ({ workspaceId }) =>
      Promise.resolve({ id: `cus_${workspaceId}` }),
    createSetupIntent: (customerId) =>
      Promise.resolve({ clientSecret: `seti_${customerId}_secret` }),
    latestCard: (customerId) =>
      Promise.resolve({
        paymentMethodId: `pm_${customerId}`,
        brand: "visa",
        last4: "4242",
      }),
    card: (paymentMethodId) =>
      Promise.resolve({ paymentMethodId, brand: "visa", last4: "4242" }),
    makeDefaultCard: () => Promise.resolve(),
    setCompany: (customerId, { name, vatId }) => {
      if (next.refuseVatId) {
        return Promise.resolve({
          ok: false,
          message: "This VAT ID does not have the right format.",
        });
      }
      companies.push({ customerId, name, vatId });
      return Promise.resolve({
        ok: true,
        vatIdStatus: vatId ? "pending" : null,
      });
    },
    createDraft: ({ customerId }) => {
      const id = `in_fake_${randomUUID()}`;
      invoices.set(id, {
        customerId,
        lines: [],
        final: false,
        chargesItself: false,
        payment: "unpaid",
        refunded: false,
      });
      return Promise.resolve({ id });
    },
    finalizeDraft: ({ stripeInvoiceId, lines, chargeAutomatically }) => {
      const invoice = find(stripeInvoiceId);
      if (invoice.final) return Promise.resolve({ ok: true });
      if (next.failFinalize) {
        next.failFinalize = false;
        return Promise.reject(new Error("Stripe timed out."));
      }
      if (!next.hasBillingAddress) {
        return Promise.resolve({ ok: false, reason: "no_billing_address" });
      }
      invoice.lines = lines;
      invoice.final = true;
      invoice.chargesItself = chargeAutomatically;
      return Promise.resolve({ ok: true });
    },
    deleteDraft: (id) => {
      invoices.delete(id);
      return Promise.resolve();
    },
    invoice: async (id) => read(id),
    payInvoice: async ({ stripeInvoiceId, offSession }) => {
      const invoice = find(stripeInvoiceId);
      if (invoice.payment !== "succeeded") invoice.payment = next.payment;
      const paid = read(stripeInvoiceId);
      return offSession ? { ...paid, clientSecret: null } : paid;
    },
    voidInvoice: async (id) => {
      const invoice = find(id);
      if (invoice.payment !== "succeeded") invoice.payment = "void";
      return read(id);
    },
    refundInvoice: async ({ stripeInvoiceId }) => {
      find(stripeInvoiceId).refunded = true;
      return { creditNoteId: `cn_${stripeInvoiceId}` };
    },
    invoiceDocument: async (id) => {
      const invoice = find(id);
      const { netCents, taxCents, totalCents } = amounts(invoice);
      return {
        number: `TEST-${id.slice(-6).toUpperCase()}`,
        issuedAt: new Date().toISOString(),
        seller: SELLER,
        buyer: { name: "Test customer", address: [], vatId: null },
        lines: invoice.lines,
        netCents,
        taxes: [{ percent: FAKE_VAT_PERCENT, cents: taxCents }],
        reverseCharge: false,
        totalCents,
        payUrl: null,
      };
    },
  };

  return { gateway, invoices, companies, next };
}
