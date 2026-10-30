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

export type ChargeStatus =
  | "succeeded"
  // Authorized on the card. Capture moves the money.
  | "requires_capture"
  // The bank wants 3-D Secure. Only the person in the browser can pass it.
  | "requires_action"
  | "processing"
  | "failed"
  | "canceled";

export interface ChargeResult {
  id: string;
  status: ChargeStatus;
  amountCents: number;
  // For Stripe.js handleNextAction. Present only while the status is requires_action.
  clientSecret: string | null;
  failureMessage: string | null;
}

export interface ChargeRequest {
  customerId: string;
  paymentMethodId: string;
  amountCents: number;
  currency: "eur";
  description: string;
  metadata: Record<string, string>;
  // The same key on a retry returns the same PaymentIntent, so a crash cannot charge twice.
  idempotencyKey: string;
  // authorize_on_session: the person is in the browser and can pass 3-D Secure. The card is only
  // authorized; captureCharge takes the money. charge_off_session: nobody is there (renewals, MCP).
  // Stripe declines when the bank asks for 3-D Secure.
  mode: "authorize_on_session" | "charge_off_session";
}

// One-off card charges outside the monthly invoice, e.g. domain registrations and renewals.
export interface ChargeGateway {
  chargeOnce: (request: ChargeRequest) => Promise<ChargeResult>;
  getCharge: (paymentIntentId: string) => Promise<ChargeResult>;
  captureCharge: (
    paymentIntentId: string,
    idempotencyKey: string,
  ) => Promise<ChargeResult>;
  // Releases an authorization that was never captured.
  cancelCharge: (paymentIntentId: string) => Promise<void>;
  refundCharge: (input: {
    paymentIntentId: string;
    idempotencyKey: string;
    metadata: Record<string, string>;
  }) => Promise<{ id: string; status: string | null }>;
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

function toCharge(intent: Stripe.PaymentIntent): ChargeResult {
  const known: readonly ChargeStatus[] = [
    "succeeded",
    "requires_capture",
    "requires_action",
    "processing",
    "canceled",
  ];
  const status =
    known.find((entry) => entry === intent.status) ?? ("failed" as const);
  return {
    id: intent.id,
    status,
    amountCents: intent.amount,
    clientSecret:
      status === "requires_action" ? (intent.client_secret ?? null) : null,
    failureMessage: intent.last_payment_error?.message ?? null,
  };
}

// Card declines come back as a failed charge. Other Stripe errors throw.
function declinedCharge(error: unknown, amountCents: number): ChargeResult {
  if (!(error instanceof Stripe.errors.StripeCardError)) throw error;
  const intent = error.payment_intent;
  const needsAuth = error.code === "authentication_required";
  return {
    id: intent?.id ?? "",
    status: needsAuth ? "requires_action" : "failed",
    amountCents,
    clientSecret: null,
    failureMessage: needsAuth
      ? "Your bank wants to confirm this payment. Make the purchase in Orbit, where you can confirm it."
      : error.message,
  };
}

export function createStripeGateway(stripe: Stripe): StripeGateway {
  return {
    chargeOnce: async (request) => {
      try {
        const intent = await stripe.paymentIntents.create(
          {
            amount: request.amountCents,
            currency: request.currency,
            customer: request.customerId,
            payment_method: request.paymentMethodId,
            automatic_payment_methods: {
              enabled: true,
              allow_redirects: "never",
            },
            confirm: true,
            capture_method:
              request.mode === "authorize_on_session" ? "manual" : "automatic",
            ...(request.mode === "charge_off_session"
              ? { off_session: true }
              : {}),
            description: request.description,
            metadata: request.metadata,
          },
          { idempotencyKey: request.idempotencyKey },
        );
        return toCharge(intent);
      } catch (error) {
        return declinedCharge(error, request.amountCents);
      }
    },
    getCharge: async (paymentIntentId) =>
      toCharge(await stripe.paymentIntents.retrieve(paymentIntentId)),
    captureCharge: async (paymentIntentId, idempotencyKey) =>
      toCharge(
        await stripe.paymentIntents.capture(
          paymentIntentId,
          {},
          { idempotencyKey },
        ),
      ),
    cancelCharge: async (paymentIntentId) => {
      await stripe.paymentIntents.cancel(paymentIntentId);
    },
    refundCharge: async ({ paymentIntentId, idempotencyKey, metadata }) => {
      const refund = await stripe.refunds.create(
        { payment_intent: paymentIntentId, metadata },
        { idempotencyKey },
      );
      return { id: refund.id, status: refund.status };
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
