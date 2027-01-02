import type { BillingInvoiceDocument } from "@soroi/suite/billing";
import type { VatIdStatus } from "~/features/billing/billing";
import Stripe from "stripe";
import { VAT_ID_STATUSES } from "~/features/billing/billing";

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
  // The invoice line, e.g. "launchdokkr.dev — registration, 1 year".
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

export type StripeInvoiceDocument = Omit<
  BillingInvoiceDocument,
  "month" | "status"
> & { status: "open" | "paid" | "void" };

export interface InvoiceReader {
  invoiceDocument: (invoiceId: string) => Promise<StripeInvoiceDocument>;
}

// One-off invoices outside the monthly invoice, e.g. domain registrations and renewals.
export interface ChargeGateway extends InvoiceReader {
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

export interface BusinessDetailsRequest {
  // The invoice name: the company name, or the workspace name when there is no company.
  name: string;
  // A normalized EU VAT ID, or null to remove it.
  vatId: string | null;
  // Used only when Stripe creates a tax ID.
  idempotencyKey: string;
}

export type BusinessDetailsResult =
  | { ok: true; verification: VatIdStatus | null }
  | { ok: false; reason: "invalid_vat_id"; message: string };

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
  // Sets the invoice name and the one EU VAT ID. Stripe Tax applies the reverse charge from it.
  setBusinessDetails: (
    customerId: string,
    request: BusinessDetailsRequest,
  ) => Promise<BusinessDetailsResult>;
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

const countryNames = new Intl.DisplayNames("en", { type: "region" });

function addressLines(address: Stripe.Address | null) {
  if (!address) return [];
  return [
    address.line1,
    address.line2,
    [address.postal_code, address.city].filter(Boolean).join(" "),
    address.state,
    address.country ? countryNames.of(address.country) : null,
  ].filter((line): line is string => Boolean(line));
}

function isoFromSeconds(seconds: number) {
  return new Date(seconds * 1000).toISOString();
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

const INVALID_VAT_ID_MESSAGE =
  "This VAT ID does not have the right format for its country. Check the number and the country prefix.";

// Stripe may add statuses. Dokkr shows an unknown one as "unavailable".
function toVatIdStatus(
  verification: Stripe.TaxId.Verification | null,
): VatIdStatus {
  const status = verification?.status;
  return VAT_ID_STATUSES.find((known) => known === status) ?? "unavailable";
}

function isInvalidTaxIdError(error: unknown) {
  return (
    error instanceof Stripe.errors.StripeInvalidRequestError &&
    (error.code === "tax_id_invalid" || error.param === "value")
  );
}

const OFF_SESSION_AUTH_MESSAGE =
  "Your bank wants to confirm this payment. Make the purchase in Soroi Deploy, where you can confirm it.";

export function createStripeGateway(stripe: Stripe): StripeGateway {
  return {
    createOneOffInvoice: async (request) => {
      const key = request.idempotencyKey;
      const draft = await stripe.invoices.create(
        {
          customer: request.customerId,
          currency: request.currency,
          collection_method: "charge_automatically",
          // Dokkr pays it with payInvoice. Stripe must not finalize or charge it later by itself.
          auto_advance: false,
          automatic_tax: { enabled: true },
          pending_invoice_items_behavior: "exclude",
          metadata: { ...request.metadata, dokkrInvoice: "one_off" },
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
              "Soroi Deploy needs your billing address to add VAT. Add your card again in Billing with its address.",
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
    invoiceDocument: async (invoiceId) => {
      const [invoice, lines] = await Promise.all([
        stripe.invoices.retrieve(invoiceId, { expand: ["account_tax_ids"] }),
        stripe.invoices
          .listLineItems(invoiceId, { limit: 100 })
          .autoPagingToArray({ limit: 1000 }),
      ]);
      if (!invoice.number) {
        throw new Error(`Stripe invoice ${invoiceId} has no number yet.`);
      }
      const totalTaxes = invoice.total_taxes ?? [];
      const taxes = await Promise.all(
        totalTaxes.flatMap((tax) =>
          tax.amount !== 0 && tax.tax_rate_details
            ? [
                stripe.taxRates
                  .retrieve(tax.tax_rate_details.tax_rate)
                  .then((rate) => ({
                    percent: rate.percentage,
                    cents: tax.amount,
                  })),
              ]
            : [],
        ),
      );
      const sellerVatId = (invoice.account_tax_ids ?? []).find(
        (taxId): taxId is Stripe.TaxId =>
          typeof taxId !== "string" && "value" in taxId,
      );
      return {
        number: invoice.number,
        issuedAt: isoFromSeconds(
          invoice.effective_at ??
            invoice.status_transitions.finalized_at ??
            invoice.created,
        ),
        paidAt: invoice.status_transitions.paid_at
          ? isoFromSeconds(invoice.status_transitions.paid_at)
          : null,
        status:
          invoice.status === "paid"
            ? "paid"
            : invoice.status === "void"
              ? "void"
              : "open",
        seller: {
          name: invoice.account_name,
          vatId: sellerVatId?.value ?? null,
        },
        buyer: {
          name: invoice.customer_name,
          address: addressLines(invoice.customer_address),
          vatId:
            invoice.customer_tax_ids?.find((taxId) => taxId.type === "eu_vat")
              ?.value ?? null,
        },
        lines: lines.map((line) => ({
          description: line.description ?? "",
          netCents: line.amount,
        })),
        netCents: invoice.subtotal,
        taxes,
        reverseCharge: totalTaxes.some(
          (tax) => tax.taxability_reason === "reverse_charge",
        ),
        totalCents: invoice.total,
        payUrl:
          invoice.status === "open"
            ? (invoice.hosted_invoice_url ?? null)
            : null,
      };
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
        { idempotencyKey: `dokkr-customer-${workspaceId}` },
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
    setBusinessDetails: async (customerId, request) => {
      const existing = (
        await stripe.customers.listTaxIds(customerId, { limit: 100 })
      ).data.filter((taxId) => taxId.type === "eu_vat");
      let kept = existing.find((taxId) => taxId.value === request.vatId);
      // The new ID is created before the old ones go, so a rejected ID keeps the old one.
      if (request.vatId && !kept) {
        try {
          kept = await stripe.customers.createTaxId(
            customerId,
            { type: "eu_vat", value: request.vatId },
            { idempotencyKey: request.idempotencyKey },
          );
        } catch (error) {
          if (!isInvalidTaxIdError(error)) throw error;
          return {
            ok: false,
            reason: "invalid_vat_id",
            message: INVALID_VAT_ID_MESSAGE,
          };
        }
      }
      for (const taxId of existing) {
        if (taxId.id !== kept?.id) {
          await stripe.customers.deleteTaxId(customerId, taxId.id);
        }
      }
      await stripe.customers.update(customerId, { name: request.name });
      return {
        ok: true,
        verification: kept ? toVatIdStatus(kept.verification) : null,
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
    }
  // VIES finished checking an EU VAT ID.
  | {
      type: "vat_id_checked";
      customerId: string;
      vatId: string;
      status: VatIdStatus;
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
        oneOff: invoice.metadata?.dokkrInvoice === "one_off",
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
        oneOff: invoice.metadata?.dokkrInvoice === "one_off",
      };
    }
    case "customer.tax_id.updated": {
      const taxId = event.data.object;
      const customerId = idOf(taxId.customer);
      if (taxId.type !== "eu_vat" || !customerId || !taxId.verification) {
        return null;
      }
      return {
        type: "vat_id_checked",
        customerId,
        vatId: taxId.value,
        status: toVatIdStatus(taxId.verification),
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
