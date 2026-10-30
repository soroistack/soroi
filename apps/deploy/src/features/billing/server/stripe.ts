import Stripe from "stripe";

export interface CardDetails {
  paymentMethodId: string;
  brand: string;
  last4: string;
}

export interface InvoiceLine {
  description: string;
  amountCents: number;
}

export interface InvoiceRequest {
  customerId: string;
  currency: string;
  description: string;
  lines: InvoiceLine[];
  metadata: Record<string, string>;
  // The same key on a retry returns the same Stripe objects, so a crash cannot double-bill.
  idempotencyKey: string;
}

export interface CreatedInvoice {
  id: string;
  hostedInvoiceUrl: string | null;
  status: string | null;
}

// Where an invoice's payment stands.
export type InvoicePaymentStatus =
  // Finalized. No payment attempt yet.
  | "unpaid"
  | "succeeded"
  // The bank wants 3-D Secure. Only the person in the browser can pass it.
  | "requires_action"
  | "processing"
  | "failed"
  // Voided: it can never be paid. Nothing was charged.
  | "void";

// A one-off invoice with one line, e.g. a domain registration. Stripe Tax adds the VAT.
export interface OneOffInvoice {
  id: string;
  status: InvoicePaymentStatus;
  hostedInvoiceUrl: string | null;
  // The net amount, the VAT Stripe Tax calculated, and what the card pays. All in cents.
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  // For Stripe.js handleNextAction. Present only while the status is requires_action on session.
  clientSecret: string | null;
  failureMessage: string | null;
}

export interface OneOffInvoiceRequest {
  customerId: string;
  currency: "eur";
  // The invoice line, e.g. "launchorbit.dev — registration, 1 year".
  description: string;
  // Excl. VAT.
  amountCents: number;
  metadata: Record<string, string>;
  // The same key on a retry returns the same invoice, so a crash cannot invoice twice.
  idempotencyKey: string;
}

export type CreatedOneOffInvoice =
  | { ok: true; invoice: OneOffInvoice }
  // Stripe Tax needs the customer's address. The card's billing address becomes it.
  | { ok: false; reason: "tax_location"; message: string };

export interface PayInvoiceRequest {
  invoiceId: string;
  paymentMethodId: string;
  // true: nobody is there (renewals, MCP). Stripe declines when the bank asks for 3-D Secure.
  // false: the person is in the browser and passes 3-D Secure with the client secret.
  offSession: boolean;
  idempotencyKey: string;
}

// One-off invoices outside the monthly invoice, e.g. domain registrations and renewals.
export interface ChargeGateway {
  // Creates and finalizes the invoice. Stripe never charges it by itself: payInvoice does.
  createOneOffInvoice: (
    request: OneOffInvoiceRequest,
  ) => Promise<CreatedOneOffInvoice>;
  payInvoice: (request: PayInvoiceRequest) => Promise<OneOffInvoice>;
  getInvoice: (invoiceId: string) => Promise<OneOffInvoice>;
  // For an open invoice that will not be paid. Its PaymentIntent is canceled.
  voidInvoice: (invoiceId: string) => Promise<OneOffInvoice>;
  // A credit note for the whole paid invoice. It refunds the card payment and corrects the VAT.
  creditInvoice: (input: {
    invoiceId: string;
    idempotencyKey: string;
    metadata: Record<string, string>;
  }) => Promise<{ creditNoteId: string; refundedCents: number }>;
}

// The Stripe calls billing makes. Tests inject a fake.
export interface StripeGateway extends ChargeGateway {
  createCustomer: (input: {
    workspaceId: string;
    name: string;
    email: string;
  }) => Promise<{ id: string }>;
  createSetupIntent: (customerId: string) => Promise<{ clientSecret: string }>;
  // The newest card on the customer, or null.
  latestCard: (customerId: string) => Promise<CardDetails | null>;
  card: (paymentMethodId: string) => Promise<CardDetails | null>;
  // Charges invoices to this card. Copies the card's billing address to the customer for Stripe Tax.
  makeDefaultCard: (
    customerId: string,
    paymentMethodId: string,
  ) => Promise<void>;
  // Creates, fills and finalizes an invoice that Stripe charges automatically.
  createInvoice: (request: InvoiceRequest) => Promise<CreatedInvoice>;
}

// Stripe sends either an ID or the expanded object.
function idOf(
  value: string | { id: string } | null | undefined,
): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

function toCard(method: Stripe.PaymentMethod): CardDetails | null {
  if (!method.card) return null;
  return {
    paymentMethodId: method.id,
    brand: method.card.brand,
    last4: method.card.last4,
  };
}

const INVOICE_EXPAND = [
  "confirmation_secret",
  "payments.data.payment.payment_intent",
];

// The newest PaymentIntent of the invoice, when Stripe expanded it.
function latestIntent(invoice: Stripe.Invoice) {
  const payment = invoice.payments?.data[0]?.payment.payment_intent;
  return payment && typeof payment !== "string" ? payment : null;
}

export function toOneOffInvoice(invoice: Stripe.Invoice): OneOffInvoice {
  const intent = latestIntent(invoice);
  const taxCents = (invoice.total_taxes ?? []).reduce(
    (sum, tax) => sum + tax.amount,
    0,
  );
  let status: InvoicePaymentStatus;
  if (invoice.status === "paid" || intent?.status === "succeeded") {
    status = "succeeded";
  } else if (invoice.status === "void") {
    status = "void";
  } else if (intent?.status === "requires_action") {
    status = "requires_action";
  } else if (intent?.status === "processing") {
    status = "processing";
  } else if (intent?.last_payment_error) {
    status = "failed";
  } else {
    status = "unpaid";
  }
  return {
    id: invoice.id,
    status,
    hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
    subtotalCents: invoice.subtotal,
    taxCents,
    totalCents: invoice.total,
    clientSecret:
      status === "requires_action"
        ? (invoice.confirmation_secret?.client_secret ??
          intent?.client_secret ??
          null)
        : null,
    failureMessage:
      status === "failed"
        ? (intent?.last_payment_error?.message ?? "The card was declined.")
        : null,
  };
}

const OFF_SESSION_AUTH_MESSAGE =
  "Your bank wants to confirm this payment. Make the purchase in Orbit, where you can confirm it.";

export function createStripeGateway(stripe: Stripe): StripeGateway {
  return {
    createOneOffInvoice: async (request) => {
      const key = request.idempotencyKey;
      const draft = await stripe.invoices.create(
        {
          customer: request.customerId,
          currency: request.currency,
          collection_method: "charge_automatically",
          // Orbit pays it with payInvoice. Stripe must not finalize or charge it later by itself.
          auto_advance: false,
          automatic_tax: { enabled: true },
          pending_invoice_items_behavior: "exclude",
          metadata: { ...request.metadata, orbitInvoice: "one_off" },
        },
        { idempotencyKey: `${key}-invoice` },
      );
      await stripe.invoiceItems.create(
        {
          customer: request.customerId,
          invoice: draft.id,
          currency: request.currency,
          amount: request.amountCents,
          description: request.description,
        },
        { idempotencyKey: `${key}-item` },
      );
      try {
        await stripe.invoices.finalizeInvoice(
          draft.id,
          { auto_advance: false },
          { idempotencyKey: `${key}-finalize` },
        );
      } catch (error) {
        if (
          error instanceof Stripe.errors.StripeError &&
          error.code === "customer_tax_location_invalid"
        ) {
          await stripe.invoices.del(draft.id);
          return {
            ok: false,
            reason: "tax_location",
            message:
              "Orbit needs your billing address to add VAT. Add your card again in Billing with its address.",
          };
        }
        throw error;
      }
      const finalized = await stripe.invoices.retrieve(draft.id, {
        expand: INVOICE_EXPAND,
      });
      return { ok: true, invoice: toOneOffInvoice(finalized) };
    },
    payInvoice: async (request) => {
      try {
        const paid = await stripe.invoices.pay(
          request.invoiceId,
          {
            payment_method: request.paymentMethodId,
            off_session: request.offSession,
            expand: INVOICE_EXPAND,
          },
          { idempotencyKey: request.idempotencyKey },
        );
        return toOneOffInvoice(paid);
      } catch (error) {
        // Declines and 3-D Secure come back as errors. The invoice's PaymentIntent tells which.
        if (!(error instanceof Stripe.errors.StripeError)) throw error;
        if (
          error.type !== "StripeCardError" &&
          error.code !== "invoice_payment_intent_requires_action"
        ) {
          throw error;
        }
        const invoice = toOneOffInvoice(
          await stripe.invoices.retrieve(request.invoiceId, {
            expand: INVOICE_EXPAND,
          }),
        );
        if (request.offSession && error.code === "authentication_required") {
          return {
            ...invoice,
            status: "requires_action",
            clientSecret: null,
            failureMessage: OFF_SESSION_AUTH_MESSAGE,
          };
        }
        if (invoice.status === "unpaid") {
          return {
            ...invoice,
            status: "failed",
            failureMessage: error.message,
          };
        }
        return invoice;
      }
    },
    getInvoice: async (invoiceId) =>
      toOneOffInvoice(
        await stripe.invoices.retrieve(invoiceId, { expand: INVOICE_EXPAND }),
      ),
    voidInvoice: async (invoiceId) => {
      await stripe.invoices.voidInvoice(invoiceId);
      return toOneOffInvoice(
        await stripe.invoices.retrieve(invoiceId, { expand: INVOICE_EXPAND }),
      );
    },
    creditInvoice: async ({ invoiceId, idempotencyKey, metadata }) => {
      const invoice = await stripe.invoices.retrieve(invoiceId);
      // A customer credit balance may have paid part of it. That part goes back to the balance.
      const refundCents = invoice.amount_paid;
      const note = await stripe.creditNotes.create(
        {
          invoice: invoiceId,
          // Whole lines, so Stripe Tax reverses each line's VAT exactly.
          lines: invoice.lines.data.map((line) => ({
            type: "invoice_line_item",
            invoice_line_item: line.id,
            quantity: line.quantity ?? 1,
          })),
          refund_amount: refundCents,
          credit_amount: invoice.total - refundCents,
          reason: "order_change",
          metadata,
        },
        { idempotencyKey },
      );
      return { creditNoteId: note.id, refundedCents: refundCents };
    },
    createCustomer: async ({ workspaceId, name, email }) => {
      const customer = await stripe.customers.create(
        { name, email, metadata: { workspaceId } },
        { idempotencyKey: `orbit-customer-${workspaceId}` },
      );
      return { id: customer.id };
    },
    createSetupIntent: async (customerId) => {
      const intent = await stripe.setupIntents.create({
        customer: customerId,
        usage: "off_session",
        automatic_payment_methods: { enabled: true, allow_redirects: "never" },
      });
      if (!intent.client_secret) {
        throw new Error("Stripe returned a SetupIntent without a secret.");
      }
      return { clientSecret: intent.client_secret };
    },
    latestCard: async (customerId) => {
      const methods = await stripe.customers.listPaymentMethods(customerId, {
        type: "card",
        limit: 1,
      });
      const [method] = methods.data;
      return method ? toCard(method) : null;
    },
    card: async (paymentMethodId) =>
      toCard(await stripe.paymentMethods.retrieve(paymentMethodId)),
    makeDefaultCard: async (customerId, paymentMethodId) => {
      const method = await stripe.paymentMethods.retrieve(paymentMethodId);
      const address = method.billing_details.address;
      await stripe.customers.update(customerId, {
        invoice_settings: { default_payment_method: paymentMethodId },
        ...(address?.country
          ? {
              address: {
                country: address.country,
                postal_code: address.postal_code ?? undefined,
                city: address.city ?? undefined,
                line1: address.line1 ?? undefined,
                line2: address.line2 ?? undefined,
                state: address.state ?? undefined,
              },
            }
          : {}),
      });
    },
    createInvoice: async (request) => {
      const key = request.idempotencyKey;
      const draft = await stripe.invoices.create(
        {
          customer: request.customerId,
          currency: request.currency,
          description: request.description,
          collection_method: "charge_automatically",
          auto_advance: true,
          automatic_tax: { enabled: true },
          pending_invoice_items_behavior: "exclude",
          metadata: request.metadata,
        },
        { idempotencyKey: `${key}-invoice` },
      );
      for (const [index, line] of request.lines.entries()) {
        await stripe.invoiceItems.create(
          {
            customer: request.customerId,
            invoice: draft.id,
            currency: request.currency,
            amount: line.amountCents,
            description: line.description,
          },
          { idempotencyKey: `${key}-item-${index}` },
        );
      }
      const finalized = await stripe.invoices.finalizeInvoice(
        draft.id,
        { auto_advance: true },
        { idempotencyKey: `${key}-finalize` },
      );
      return {
        id: finalized.id,
        hostedInvoiceUrl: finalized.hosted_invoice_url ?? null,
        status: finalized.status,
      };
    },
  };
}

// Facts billing reads from a Stripe event. Other events are ignored.
export type BillingEvent =
  | {
      type: "card_setup_succeeded";
      customerId: string;
      paymentMethodId: string;
    }
  | { type: "card_detached"; paymentMethodId: string }
  | {
      type: "invoice_paid";
      invoiceId: string;
      billingPeriodId: string | null;
      customerId: string | null;
      hostedInvoiceUrl: string | null;
      // A one-off invoice (e.g. a domain), not a monthly one.
      oneOff: boolean;
    }
  | {
      type: "invoice_payment_failed";
      invoiceId: string;
      billingPeriodId: string | null;
      customerId: string | null;
      oneOff: boolean;
    };

export function toBillingEvent(event: Stripe.Event): BillingEvent | null {
  switch (event.type) {
    case "setup_intent.succeeded": {
      const intent = event.data.object;
      const customerId = idOf(intent.customer);
      const paymentMethodId = idOf(intent.payment_method);
      if (!customerId || !paymentMethodId) return null;
      return { type: "card_setup_succeeded", customerId, paymentMethodId };
    }
    case "payment_method.detached":
      return { type: "card_detached", paymentMethodId: event.data.object.id };
    case "invoice.paid": {
      const invoice = event.data.object;
      if (!invoice.id) return null;
      return {
        type: "invoice_paid",
        invoiceId: invoice.id,
        billingPeriodId: invoice.metadata?.billingPeriodId ?? null,
        customerId: idOf(invoice.customer),
        hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
        oneOff: invoice.metadata?.orbitInvoice === "one_off",
      };
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object;
      if (!invoice.id) return null;
      return {
        type: "invoice_payment_failed",
        invoiceId: invoice.id,
        billingPeriodId: invoice.metadata?.billingPeriodId ?? null,
        customerId: idOf(invoice.customer),
        oneOff: invoice.metadata?.orbitInvoice === "one_off",
      };
    }
    default:
      return null;
  }
}

// Checks the Stripe-Signature header against the raw request body.
export async function verifyStripeEvent(
  rawBody: string,
  signature: string | null,
  secret: string,
): Promise<{ ok: true; event: Stripe.Event } | { ok: false }> {
  if (!signature || !secret) return { ok: false };
  try {
    const event = await Stripe.webhooks.constructEventAsync(
      rawBody,
      signature,
      secret,
    );
    return { ok: true, event };
  } catch {
    return { ok: false };
  }
}
