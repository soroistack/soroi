import assert from "node:assert/strict";
import { describe, test } from "node:test";
import Stripe from "stripe";
import {
  createStripeGateway,
  readStripeEvent,
  toBillingEvent,
  toStripeInvoice,
} from "~/features/billing/server/stripe";

const secret = "whsec_test_secret";

describe("stripe webhook", () => {
  const body = JSON.stringify({
    id: "evt_1",
    object: "event",
    type: "invoice.paid",
    data: { object: { id: "in_1", object: "invoice" } },
  });
  const sign = (payload: string, key = secret) =>
    Stripe.webhooks.generateTestHeaderString({ payload, secret: key });

  test("only an unchanged body with the right signature is read", async () => {
    const event = await readStripeEvent(body, sign(body), secret);
    assert.ok(event);
    assert.deepEqual(toBillingEvent(event), {
      type: "invoice_paid",
      stripeInvoiceId: "in_1",
    });
    const changed = body.replace("in_1", "in_2");
    assert.equal(await readStripeEvent(changed, sign(body), secret), null);
    assert.equal(
      await readStripeEvent(body, sign(body, "whsec_other"), secret),
      null,
    );
    assert.equal(await readStripeEvent(body, null, secret), null);
  });
});

test("an invoice shows its VAT, payment state and 3-D Secure secret", () => {
  const read = (changes: object, intent: object | null) =>
    toStripeInvoice({
      id: "in_1",
      status: "open",
      subtotal: 1000,
      total: 1240,
      total_taxes: [{ amount: 240 }],
      confirmation_secret: { client_secret: "pi_1_secret" },
      payments: {
        data: intent ? [{ payment: { payment_intent: intent } }] : [],
      },
      ...changes,
    } as unknown as Stripe.Invoice);

  const open = read({}, null);
  assert.equal(open.payment, "unpaid");
  assert.equal(open.taxCents, 240);
  assert.equal(open.clientSecret, null);
  const waiting = read({}, { status: "requires_action" });
  assert.equal(waiting.payment, "requires_action");
  assert.equal(waiting.clientSecret, "pi_1_secret");
  const failed = read(
    {},
    {
      status: "requires_payment_method",
      last_payment_error: { message: "Your card has insufficient funds." },
    },
  );
  assert.equal(failed.payment, "failed");
  assert.equal(failed.failureMessage, "Your card has insufficient funds.");
  assert.equal(read({ status: "paid" }, null).payment, "succeeded");
  assert.equal(read({ status: "void" }, null).payment, "void");
});

test("a draft that stopped halfway gets only its missing lines", async () => {
  const created: { description: string; amount: number }[] = [];
  let status = "draft";
  const stripe = {
    invoices: {
      retrieve: async () => ({ status }),
      finalizeInvoice: async (_id: string, options: object) => {
        assert.deepEqual(options, { auto_advance: true });
        status = "open";
      },
    },
    invoiceItems: {
      list: () => ({
        autoPagingToArray: async () => [{ metadata: { line: "0" } }],
      }),
      create: async (item: { description: string; amount: number }) => {
        created.push(item);
      },
    },
  };
  const finalize = () =>
    createStripeGateway(stripe as unknown as Stripe).finalizeDraft({
      stripeInvoiceId: "in_1",
      customerId: "cus_1",
      lines: [
        { app: "deploy", description: "CX33 server", netCents: 899 },
        { app: "deploy", description: "Volume, 80 GB", netCents: 483 },
      ],
      chargeAutomatically: true,
    });
  assert.deepEqual(await finalize(), { ok: true });
  assert.deepEqual(await finalize(), { ok: true });
  assert.deepEqual(
    created.map(({ description, amount }) => ({ description, amount })),
    [{ description: "Volume, 80 GB", amount: 483 }],
  );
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
              {
                description: "CX33 server in Falkenstein",
                amount: 899,
                metadata: { app: "deploy" },
              },
              {
                description: "Volume, 80 GB",
                amount: 483,
                metadata: {},
              },
            ]),
        }),
      },
      taxRates: { retrieve: () => Promise.resolve({ percentage: 24 }) },
    };
    return createStripeGateway(stripe as unknown as Stripe).invoiceDocument(
      "in_1",
    );
  }

  test("has the lines, both parties, the VAT and a way to pay", async () => {
    assert.deepEqual(
      await read({
        total_taxes: [
          {
            amount: 332,
            taxability_reason: "standard_rated",
            tax_rate_details: { tax_rate: "txr_1" },
          },
        ],
      }),
      {
        number: "SOROI-0012",
        issuedAt: "2025-12-02T00:00:00.000Z",
        seller: { name: "Seller OÜ", vatId: "EE100000000" },
        buyer: {
          name: "Nordwind GmbH",
          address: ["Torstraße 14", "10119 Berlin", "Germany"],
          vatId: "DE123456789",
        },
        lines: [
          {
            app: "deploy",
            description: "CX33 server in Falkenstein",
            netCents: 899,
          },
          { app: null, description: "Volume, 80 GB", netCents: 483 },
        ],
        netCents: 1382,
        taxes: [{ percent: 24, cents: 332 }],
        reverseCharge: false,
        totalCents: 1714,
        payUrl: "https://invoice.stripe.com/i/1",
      },
    );
  });

  test("says reverse charge without VAT", async () => {
    const document = await read({
      total: 1382,
      total_taxes: [
        {
          amount: 0,
          taxability_reason: "reverse_charge",
          tax_rate_details: { tax_rate: "txr_1" },
        },
      ],
    });
    assert.deepEqual(document.taxes, []);
    assert.equal(document.reverseCharge, true);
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

  test("creates the new VAT ID before it deletes the old one, then sets the name", async () => {
    const stripe = fakeStripe([old]);
    assert.deepEqual(
      await stripe.gateway.setCompany("cus_1", {
        name: "Acme GmbH",
        vatId: "DE123456789",
        idempotencyKey: "key-1",
      }),
      { ok: true, vatIdStatus: "pending" },
    );
    assert.deepEqual(stripe.calls, [
      "create DE123456789",
      "delete txi_old",
      "name Acme GmbH",
    ]);
  });

  test("keeps a VAT ID that is already there and removes it on null", async () => {
    const same = fakeStripe([{ ...old, verification: { status: "verified" } }]);
    assert.deepEqual(
      await same.gateway.setCompany("cus_1", {
        name: "Acme",
        vatId: old.value,
        idempotencyKey: "key-2",
      }),
      { ok: true, vatIdStatus: "verified" },
    );
    assert.deepEqual(same.calls, ["name Acme"]);

    const cleared = fakeStripe([old]);
    assert.deepEqual(
      await cleared.gateway.setCompany("cus_1", {
        name: "Workspace",
        vatId: null,
        idempotencyKey: "key-3",
      }),
      { ok: true, vatIdStatus: null },
    );
    assert.deepEqual(cleared.calls, ["delete txi_old", "name Workspace"]);
  });

  test("maps a refused format to a plain message and keeps the old VAT ID", async () => {
    const stripe = fakeStripe([old]);
    stripe.rejectNext();
    const result = await stripe.gateway.setCompany("cus_1", {
      name: "Acme",
      vatId: "DE1",
      idempotencyKey: "key-4",
    });
    assert.equal(result.ok, false);
    assert.doesNotMatch(JSON.stringify(result), /internal detail/);
    assert.deepEqual(stripe.calls, ["create DE1"]);
  });
});
