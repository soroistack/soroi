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

// The Stripe calls billing makes. Tests inject a fake.
export interface StripeGateway {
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

export function createStripeGateway(stripe: Stripe): StripeGateway {
  return {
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
    }
  | {
      type: "invoice_payment_failed";
      invoiceId: string;
      billingPeriodId: string | null;
      customerId: string | null;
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
