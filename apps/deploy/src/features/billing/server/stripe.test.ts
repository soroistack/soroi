import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import {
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
        metadata: { orbitInvoice: "one_off", orderId: "o1" },
      }),
    ).toMatchObject({ type: "invoice_paid", invoiceId: "in_3", oneOff: true });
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
