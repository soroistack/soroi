import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import {
  createStripeGateway,
  toBillingEvent,
  toOneOffInvoice,
  verifyStripeEvent,
} from "~/features/billing/server/stripe";

const secret = "whsec_test_secret";

function eventBody(type: string, object: Record<string, unknown>) {
  return JSON.stringify({
    id: "evt_1",
    object: "event",
    type,
    data: { object },
  });
}

function sign(payload: string, key = secret) {
  return Stripe.webhooks.generateTestHeaderString({ payload, secret: key });
}

describe("stripe webhook", () => {
  it("accepts a correctly signed body", async () => {
    const body = eventBody("invoice.paid", {
      id: "in_1",
      object: "invoice",
      customer: "cus_1",
      hosted_invoice_url: "https://invoice.stripe.com/i/1",
      metadata: { billingPeriodId: "period-1" },
    });
    const result = await verifyStripeEvent(body, sign(body), secret);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(toBillingEvent(result.event)).toEqual({
      type: "invoice_paid",
      invoiceId: "in_1",
      billingPeriodId: "period-1",
      customerId: "cus_1",
      hostedInvoiceUrl: "https://invoice.stripe.com/i/1",
      oneOff: false,
    });
  });

  it("rejects a wrong secret, a changed body and a missing header", async () => {
    const body = eventBody("invoice.paid", { id: "in_1", object: "invoice" });
    expect(
      await verifyStripeEvent(body, sign(body, "whsec_other"), secret),
    ).toEqual({ ok: false });
    expect(
      await verifyStripeEvent(body.replace("in_1", "in_2"), sign(body), secret),
    ).toEqual({ ok: false });
    expect(await verifyStripeEvent(body, null, secret)).toEqual({ ok: false });
    expect(await verifyStripeEvent(body, sign(body), "")).toEqual({
      ok: false,
    });
  });

  it("maps the events billing handles and ignores the rest", async () => {
    async function mapped(type: string, object: Record<string, unknown>) {
      const body = eventBody(type, object);
      const result = await verifyStripeEvent(body, sign(body), secret);
      if (!result.ok) throw new Error("Signature check failed.");
      return toBillingEvent(result.event);
    }
    expect(
      await mapped("setup_intent.succeeded", {
        id: "seti_1",
        object: "setup_intent",
        customer: "cus_1",
        payment_method: { id: "pm_1", object: "payment_method" },
      }),
    ).toEqual({
      type: "card_setup_succeeded",
      customerId: "cus_1",
      paymentMethodId: "pm_1",
    });
    expect(
      await mapped("payment_method.detached", {
        id: "pm_1",
        object: "payment_method",
        customer: null,
      }),
    ).toEqual({ type: "card_detached", paymentMethodId: "pm_1" });
    expect(
      await mapped("invoice.payment_failed", {
        id: "in_2",
        object: "invoice",
        customer: { id: "cus_2", object: "customer" },
        metadata: {},
      }),
    ).toEqual({
      type: "invoice_payment_failed",
      invoiceId: "in_2",
      billingPeriodId: null,
      customerId: "cus_2",
      oneOff: false,
    });
    expect(
      await mapped("invoice.paid", {
        id: "in_3",
        object: "invoice",
        customer: "cus_3",
        hosted_invoice_url: "https://invoice.stripe.test/in_3",
        metadata: { dokkrInvoice: "one_off", orderId: "o1" },
      }),
    ).toMatchObject({ type: "invoice_paid", invoiceId: "in_3", oneOff: true });
    expect(
      await mapped("customer.tax_id.updated", {
        id: "txi_1",
        object: "tax_id",
        type: "eu_vat",
        value: "DE123456789",
        customer: "cus_4",
        verification: { status: "verified" },
      }),
    ).toEqual({
      type: "vat_id_checked",
      customerId: "cus_4",
      vatId: "DE123456789",
      status: "verified",
    });
    expect(
      await mapped("customer.tax_id.updated", {
        id: "txi_2",
        object: "tax_id",
        type: "us_ein",
        value: "12-3456789",
        customer: "cus_4",
        verification: { status: "verified" },
      }),
    ).toBeNull();
    expect(
      await mapped("customer.subscription.updated", {
        id: "sub_1",
        object: "subscription",
      }),
    ).toBeNull();
  });
});

describe("one-off invoices", () => {
  function invoice(
    overrides: Record<string, unknown>,
    intent: Record<string, unknown> | null,
  ) {
    return {
      id: "in_1",
      object: "invoice",
      status: "open",
      subtotal: 1000,
      total: 1240,
      total_taxes: [{ amount: 240 }],
      hosted_invoice_url: "https://invoice.stripe.test/in_1",
      confirmation_secret: {
        client_secret: "pi_1_secret",
        type: "payment_intent",
      },
      payments: {
        data: intent
          ? [{ payment: { type: "payment_intent", payment_intent: intent } }]
          : [],
      },
      ...overrides,
    } as unknown as Stripe.Invoice;
  }

  it("reads VAT, the payment state and the 3-D Secure client secret", () => {
    expect(toOneOffInvoice(invoice({}, null))).toMatchObject({
      status: "unpaid",
      subtotalCents: 1000,
      taxCents: 240,
      totalCents: 1240,
      clientSecret: null,
    });
    expect(
      toOneOffInvoice(
        invoice(
          {},
          {
            id: "pi_1",
            status: "requires_action",
            client_secret: "pi_1_other",
          },
        ),
      ),
    ).toMatchObject({ status: "requires_action", clientSecret: "pi_1_secret" });
    expect(
      toOneOffInvoice(
        invoice(
          {},
          {
            id: "pi_1",
            status: "requires_payment_method",
            last_payment_error: {
              message: "Your card has insufficient funds.",
            },
          },
        ),
      ),
    ).toMatchObject({
      status: "failed",
      failureMessage: "Your card has insufficient funds.",
      clientSecret: null,
    });
    expect(toOneOffInvoice(invoice({ status: "paid" }, null)).status).toBe(
      "succeeded",
    );
    expect(toOneOffInvoice(invoice({ status: "void" }, null)).status).toBe(
      "void",
    );
  });
});

describe("invoice document", () => {
  const invoice = {
    number: "SOROI-0012",
    created: 1764547200,
    effective_at: null,
    status: "open",
    status_transitions: { finalized_at: 1764633600, paid_at: null },
    account_name: "Seller OÜ",
    account_tax_ids: [{ id: "txi_1", object: "tax_id", value: "EE100000000" }],
    customer_name: "Nordwind GmbH",
    customer_address: {
      line1: "Torstraße 14",
      line2: null,
      postal_code: "10119",
      city: "Berlin",
      state: null,
      country: "DE",
    },
    customer_tax_ids: [{ type: "eu_vat", value: "DE123456789" }],
    subtotal: 1382,
    total: 1714,
    hosted_invoice_url: "https://invoice.stripe.com/i/1",
  };

  function read(changes: object) {
    const stripe = {
      invoices: {
        retrieve: () => Promise.resolve({ ...invoice, ...changes }),
        listLineItems: () => ({
          autoPagingToArray: () =>
            Promise.resolve([
              { description: "CX33 server in Falkenstein", amount: 899 },
              { description: "Volume, 80 GB", amount: 483 },
            ]),
        }),
      },
      taxRates: { retrieve: () => Promise.resolve({ percentage: 24 }) },
    };
    return createStripeGateway(stripe as unknown as Stripe).invoiceDocument(
      "in_1",
    );
  }

  it("has the lines, both parties, the VAT and a way to pay", async () => {
    expect(
      await read({
        total_taxes: [
          {
            amount: 332,
            taxability_reason: "standard_rated",
            tax_rate_details: { tax_rate: "txr_1" },
          },
        ],
      }),
    ).toEqual({
      number: "SOROI-0012",
      issuedAt: "2025-12-02T00:00:00.000Z",
      paidAt: null,
      status: "open",
      seller: { name: "Seller OÜ", vatId: "EE100000000" },
      buyer: {
        name: "Nordwind GmbH",
        address: ["Torstraße 14", "10119 Berlin", "Germany"],
        vatId: "DE123456789",
      },
      lines: [
        { description: "CX33 server in Falkenstein", netCents: 899 },
        { description: "Volume, 80 GB", netCents: 483 },
      ],
      netCents: 1382,
      taxes: [{ percent: 24, cents: 332 }],
      reverseCharge: false,
      totalCents: 1714,
      payUrl: "https://invoice.stripe.com/i/1",
    });
  });

  it("says reverse charge without VAT, and a paid invoice has no pay link", async () => {
    expect(
      await read({
        status: "paid",
        total: 1382,
        total_taxes: [
          {
            amount: 0,
            taxability_reason: "reverse_charge",
            tax_rate_details: { tax_rate: "txr_1" },
          },
        ],
      }),
    ).toMatchObject({
      status: "paid",
      taxes: [],
      reverseCharge: true,
      totalCents: 1382,
      payUrl: null,
    });
  });
});

describe("business details", () => {
  function fakeStripe(
    existing: {
      id: string;
      type: string;
      value: string;
      verification?: { status: string };
    }[],
  ) {
    const calls: string[] = [];
    let rejectNext = false;
    const customers = {
      listTaxIds: () => Promise.resolve({ data: existing }),
      createTaxId: (_customer: string, params: { value: string }) => {
        calls.push(`create ${params.value}`);
        if (rejectNext) {
          return Promise.reject(
            new Stripe.errors.StripeInvalidRequestError({
              type: "invalid_request_error",
              code: "tax_id_invalid",
              param: "value",
              message: "Invalid value for eu_vat (internal detail).",
            }),
          );
        }
        return Promise.resolve({
          id: "txi_new",
          type: "eu_vat",
          value: params.value,
          verification: { status: "pending" },
        });
      },
      deleteTaxId: (_customer: string, id: string) => {
        calls.push(`delete ${id}`);
        return Promise.resolve({ id, deleted: true });
      },
      update: (_customer: string, params: { name: string }) => {
        calls.push(`name ${params.name}`);
        return Promise.resolve({});
      },
    };
    return {
      gateway: createStripeGateway({ customers } as unknown as Stripe),
      calls,
      rejectNext: () => {
        rejectNext = true;
      },
    };
  }

  const old = { id: "txi_old", type: "eu_vat", value: "FR12345678901" };

  it("creates the new VAT ID before it deletes the old one, then sets the name", async () => {
    const stripe = fakeStripe([old]);
    expect(
      await stripe.gateway.setBusinessDetails("cus_1", {
        name: "Acme GmbH",
        vatId: "DE123456789",
        idempotencyKey: "key-1",
      }),
    ).toEqual({ ok: true, verification: "pending" });
    expect(stripe.calls).toEqual([
      "create DE123456789",
      "delete txi_old",
      "name Acme GmbH",
    ]);
  });

  it("keeps a VAT ID that is already there and removes it on null", async () => {
    const same = fakeStripe([{ ...old, verification: { status: "verified" } }]);
    expect(
      await same.gateway.setBusinessDetails("cus_1", {
        name: "Acme",
        vatId: old.value,
        idempotencyKey: "key-2",
      }),
    ).toEqual({ ok: true, verification: "verified" });
    expect(same.calls).toEqual(["name Acme"]);

    const cleared = fakeStripe([old]);
    expect(
      await cleared.gateway.setBusinessDetails("cus_1", {
        name: "Workspace",
        vatId: null,
        idempotencyKey: "key-3",
      }),
    ).toEqual({ ok: true, verification: null });
    expect(cleared.calls).toEqual(["delete txi_old", "name Workspace"]);
  });

  it("maps a refused format to a plain message and keeps the old VAT ID", async () => {
    const stripe = fakeStripe([old]);
    stripe.rejectNext();
    const result = await stripe.gateway.setBusinessDetails("cus_1", {
      name: "Acme",
      vatId: "DE1",
      idempotencyKey: "key-4",
    });
    expect(result).toMatchObject({ ok: false, reason: "invalid_vat_id" });
    expect(JSON.stringify(result)).not.toContain("internal detail");
    expect(stripe.calls).toEqual(["create DE1"]);
  });
});
