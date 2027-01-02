import type { SuiteAppId } from "@soroi/suite/apps";
import type { InvoiceDocument, VatIdStatus } from "~/features/billing/billing";
import Stripe from "stripe";
import { VAT_ID_STATUSES } from "~/features/billing/billing";

export type CardDetails = {
  paymentMethodId: string;
  brand: string;
  last4: string;
};

export type InvoiceLine = {
  app: SuiteAppId;
  description: string;
  netCents: number;
};

export type InvoicePayment =
  | "unpaid"
  | "succeeded"
  | "requires_action"
  | "processing"
  | "failed"
  | "void";

export type StripeInvoice = {
  id: string;
  payment: InvoicePayment;
  netCents: number;
  taxCents: number;
  totalCents: number;
  clientSecret: string | null;
  failureMessage: string | null;
};

export type StripeGateway = {
  createCustomer: (input: {
    workspaceId: string;
    name: string;
    email: string;
  }) => Promise<{ id: string }>;
  createSetupIntent: (customerId: string) => Promise<{ clientSecret: string }>;
  latestCard: (customerId: string) => Promise<CardDetails | null>;
  card: (paymentMethodId: string) => Promise<CardDetails | null>;
  makeDefaultCard: (
    customerId: string,
    paymentMethodId: string,
  ) => Promise<void>;
  setCompany: (
    customerId: string,
    input: { name: string; vatId: string | null; idempotencyKey: string },
  ) => Promise<
    | { ok: true; vatIdStatus: VatIdStatus | null }
    | { ok: false; message: string }
  >;
  createDraft: (input: {
    customerId: string;
    workspaceId: string;
    invoiceId: string;
  }) => Promise<{ id: string }>;
  finalizeDraft: (input: {
    stripeInvoiceId: string;
    customerId: string;
    lines: InvoiceLine[];
    chargeAutomatically: boolean;
  }) => Promise<{ ok: true } | { ok: false; reason: "no_billing_address" }>;
  deleteDraft: (stripeInvoiceId: string) => Promise<void>;
  invoice: (stripeInvoiceId: string) => Promise<StripeInvoice>;
  payInvoice: (input: {
    stripeInvoiceId: string;
    paymentMethodId: string;
    offSession: boolean;
  }) => Promise<StripeInvoice>;
  voidInvoice: (stripeInvoiceId: string) => Promise<StripeInvoice>;
  refundInvoice: (input: {
    stripeInvoiceId: string;
    idempotencyKey: string;
  }) => Promise<{ creditNoteId: string }>;
  invoiceDocument: (stripeInvoiceId: string) => Promise<InvoiceDocument>;
};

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

function latestIntent(invoice: Stripe.Invoice) {
  const payment = invoice.payments?.data[0]?.payment.payment_intent;
  return payment && typeof payment !== "string" ? payment : null;
}

export function toStripeInvoice(invoice: Stripe.Invoice): StripeInvoice {
  const intent = latestIntent(invoice);
  const payment = paymentOf(invoice, intent);
  return {
    id: invoice.id,
    payment,
    netCents: invoice.subtotal,
    taxCents: (invoice.total_taxes ?? []).reduce(
      (sum, tax) => sum + tax.amount,
      0,
    ),
    totalCents: invoice.total,
    clientSecret:
      payment === "requires_action"
        ? (invoice.confirmation_secret?.client_secret ??
          intent?.client_secret ??
          null)
        : null,
    failureMessage:
      payment === "failed"
        ? (intent?.last_payment_error?.message ?? "The card was declined.")
        : null,
  };
}

function paymentOf(
  invoice: Stripe.Invoice,
  intent: Stripe.PaymentIntent | null,
): InvoicePayment {
  if (invoice.status === "paid" || intent?.status === "succeeded") {
    return "succeeded";
  }
  if (invoice.status === "void") return "void";
  if (intent?.status === "requires_action") return "requires_action";
  if (intent?.status === "processing") return "processing";
  return intent?.last_payment_error ? "failed" : "unpaid";
}

const INVALID_VAT_ID_MESSAGE =
  "This VAT ID does not have the right format for its country. Check the number and the country prefix.";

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
  "Your bank wants to confirm this payment. Buy it in the browser, where you can confirm it.";

export function createStripeGateway(stripe: Stripe): StripeGateway {
  const readInvoice = async (id: string) =>
    toStripeInvoice(
      await stripe.invoices.retrieve(id, { expand: INVOICE_EXPAND }),
    );

  return {
    createCustomer: async ({ workspaceId, name, email }) => {
      const customer = await stripe.customers.create(
        { name, email, metadata: { workspaceId } },
        { idempotencyKey: `soroi-customer-${workspaceId}` },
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
    setCompany: async (customerId, request) => {
      const existing = (
        await stripe.customers.listTaxIds(customerId, { limit: 100 })
      ).data.filter((taxId) => taxId.type === "eu_vat");
      let kept = existing.find((taxId) => taxId.value === request.vatId);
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
        vatIdStatus: kept ? toVatIdStatus(kept.verification) : null,
      };
    },
    createDraft: async ({ customerId, workspaceId, invoiceId }) => {
      const draft = await stripe.invoices.create(
        {
          customer: customerId,
          currency: "eur",
          collection_method: "charge_automatically",
          auto_advance: false,
          automatic_tax: { enabled: true },
          pending_invoice_items_behavior: "exclude",
          metadata: { workspaceId, soroiInvoiceId: invoiceId },
        },
        { idempotencyKey: `soroi-invoice-${invoiceId}` },
      );
      return { id: draft.id };
    },
    finalizeDraft: async (input) => {
      const id = input.stripeInvoiceId;
      const draft = await stripe.invoices.retrieve(id);
      if (draft.status !== "draft") return { ok: true };
      const items = await stripe.invoiceItems
        .list({ invoice: id, limit: 100 })
        .autoPagingToArray({ limit: 1000 });
      const added = new Set(items.map((item) => item.metadata?.line));
      for (const [index, line] of input.lines.entries()) {
        if (added.has(String(index))) continue;
        await stripe.invoiceItems.create(
          {
            customer: input.customerId,
            invoice: id,
            currency: "eur",
            amount: line.netCents,
            description: line.description,
            metadata: { line: String(index), app: line.app },
          },
          { idempotencyKey: `${id}-line-${index}` },
        );
      }
      try {
        await stripe.invoices.finalizeInvoice(id, {
          auto_advance: input.chargeAutomatically,
        });
      } catch (error) {
        if (
          error instanceof Stripe.errors.StripeError &&
          error.code === "customer_tax_location_invalid"
        ) {
          return { ok: false, reason: "no_billing_address" };
        }
        throw error;
      }
      return { ok: true };
    },
    deleteDraft: async (id) => {
      await stripe.invoices.del(id);
    },
    invoice: readInvoice,
    payInvoice: async (request) => {
      try {
        return toStripeInvoice(
          await stripe.invoices.pay(request.stripeInvoiceId, {
            payment_method: request.paymentMethodId,
            off_session: request.offSession,
            expand: INVOICE_EXPAND,
          }),
        );
      } catch (error) {
        if (!(error instanceof Stripe.errors.StripeError)) throw error;
        if (
          error.type !== "StripeCardError" &&
          error.code !== "invoice_payment_intent_requires_action"
        ) {
          throw error;
        }
        const invoice = toStripeInvoice(
          await stripe.invoices.retrieve(request.stripeInvoiceId, {
            expand: INVOICE_EXPAND,
          }),
        );
        if (request.offSession && error.code === "authentication_required") {
          return {
            ...invoice,
            payment: "requires_action",
            clientSecret: null,
            failureMessage: OFF_SESSION_AUTH_MESSAGE,
          };
        }
        if (invoice.payment === "unpaid") {
          return {
            ...invoice,
            payment: "failed",
            failureMessage: error.message,
          };
        }
        return invoice;
      }
    },
    voidInvoice: async (id) => {
      await stripe.invoices.voidInvoice(id);
      return readInvoice(id);
    },
    refundInvoice: async ({ stripeInvoiceId, idempotencyKey }) => {
      const invoice = await stripe.invoices.retrieve(stripeInvoiceId);
      const note = await stripe.creditNotes.create(
        {
          invoice: stripeInvoiceId,
          lines: invoice.lines.data.map((line) => ({
            type: "invoice_line_item",
            invoice_line_item: line.id,
            quantity: line.quantity ?? 1,
          })),
          refund_amount: invoice.amount_paid,
          credit_amount: invoice.total - invoice.amount_paid,
          reason: "order_change",
        },
        { idempotencyKey },
      );
      return { creditNoteId: note.id };
    },
    invoiceDocument: async (id) => {
      const [invoice, lines] = await Promise.all([
        stripe.invoices.retrieve(id, { expand: ["account_tax_ids"] }),
        stripe.invoices
          .listLineItems(id, { limit: 100 })
          .autoPagingToArray({ limit: 1000 }),
      ]);
      if (!invoice.number) {
        throw new Error(`Stripe invoice ${id} has no number yet.`);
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
          app: line.metadata.app ?? null,
          description: line.description ?? "",
          netCents: line.amount,
        })),
        netCents: invoice.subtotal,
        taxes,
        reverseCharge: totalTaxes.some(
          (tax) => tax.taxability_reason === "reverse_charge",
        ),
        totalCents: invoice.total,
        payUrl: invoice.hosted_invoice_url ?? null,
      };
    },
  };
}

export type BillingEvent =
  | { type: "card_added"; customerId: string; paymentMethodId: string }
  | { type: "card_detached"; paymentMethodId: string }
  | { type: "invoice_paid"; stripeInvoiceId: string }
  | { type: "invoice_payment_failed"; stripeInvoiceId: string }
  | {
      type: "vat_id_checked";
      customerId: string;
      vatId: string;
      status: VatIdStatus;
    };

export function toBillingEvent(event: Stripe.Event): BillingEvent | null {
  switch (event.type) {
    case "setup_intent.succeeded": {
      const customerId = idOf(event.data.object.customer);
      const paymentMethodId = idOf(event.data.object.payment_method);
      return customerId && paymentMethodId
        ? { type: "card_added", customerId, paymentMethodId }
        : null;
    }
    case "payment_method.detached":
      return { type: "card_detached", paymentMethodId: event.data.object.id };
    case "invoice.paid":
      return { type: "invoice_paid", stripeInvoiceId: event.data.object.id };
    case "invoice.payment_failed":
      return {
        type: "invoice_payment_failed",
        stripeInvoiceId: event.data.object.id,
      };
    case "customer.tax_id.updated": {
      const taxId = event.data.object;
      const customerId = idOf(taxId.customer);
      return taxId.type === "eu_vat" && customerId && taxId.verification
        ? {
            type: "vat_id_checked",
            customerId,
            vatId: taxId.value,
            status: toVatIdStatus(taxId.verification),
          }
        : null;
    }
    default:
      return null;
  }
}

export async function readStripeEvent(
  body: string,
  signature: string | null,
  secret: string,
) {
  if (!signature) return null;
  try {
    return await Stripe.webhooks.constructEventAsync(body, signature, secret);
  } catch {
    return null;
  }
}
