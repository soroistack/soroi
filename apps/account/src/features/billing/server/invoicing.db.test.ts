import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import type { PurchaseRequest } from "@soroi/suite/billing";
import { createAuth, pg as pgAdapter } from "@soroi/auth";
import { signBillingMessage } from "@soroi/suite/billing";
import pg from "pg";
import { companyDetails } from "~/features/billing/company-details";
import { readAccount } from "~/features/billing/server/accounts";
import { saveNewestCard, startCard } from "~/features/billing/server/cards";
import { recordCharge } from "~/features/billing/server/charges";
import { setCompany } from "~/features/billing/server/company";
import { createFakeStripe } from "~/features/billing/server/fake-stripe";
import { listInvoices, readInvoice } from "~/features/billing/server/invoices";
import { migrateBilling } from "~/features/billing/server/migrations";
import { runMonthlyInvoices } from "~/features/billing/server/monthly-invoices";
import { handlePurchaseRequest } from "~/features/billing/server/purchase-request";
import { applyBillingEvent } from "~/features/billing/server/webhook";

const databaseUrl = process.env.TEST_DATABASE_URL;
const secret = "test-deploy-secret-0123456789-0123456789";

describe("cards and invoices", { skip: !databaseUrl }, () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
  const workspaceIds: string[] = [];

  async function newWorkspace() {
    const { rows } = await pool.query<{ id: string; name: string }>(
      "insert into auth.workspaces (name) values ('Põhjala Rehvid') returning id, name",
    );
    workspaceIds.push(rows[0]!.id);
    return rows[0]!;
  }

  async function withCard() {
    const stripe = createFakeStripe();
    const workspace = await newWorkspace();
    await startCard(pool, stripe.gateway, {
      workspace,
      email: "mari@example.test",
    });
    await saveNewestCard(pool, stripe.gateway, workspace.id);
    return { stripe, workspace };
  }

  before(async () => {
    await createAuth({
      url: "http://localhost:3000",
      secret: "test-identity-secret-test-identity-secret",
      db: pgAdapter(pool),
      methods: [],
      workspaces: { roles: ["owner", "admin", "member"] },
      migrate: "manual",
    }).migrate();
    await migrateBilling(pool);
  });

  after(async () => {
    for (const table of ["charges", "invoices", "accounts"]) {
      await pool.query(
        `delete from billing.${table} where workspace_id = any($1)`,
        [workspaceIds],
      );
    }
    await pool.query("delete from auth.workspaces where id = any($1)", [
      workspaceIds,
    ]);
    await pool.end();
  });

  test("the company is saved without a card and reaches Stripe with the first card", async () => {
    const stripe = createFakeStripe();
    const workspace = await newWorkspace();
    const details = companyDetails.parse({
      companyName: " Põhjala Rehvid OÜ ",
      vatId: "ee 102 345 678",
    });
    await setCompany(pool, stripe.gateway, { workspace, ...details });
    assert.deepEqual(stripe.companies, []);

    await startCard(pool, stripe.gateway, {
      workspace,
      email: "mari@example.test",
    });
    assert.deepEqual(stripe.companies, [
      {
        customerId: `cus_${workspace.id}`,
        name: "Põhjala Rehvid OÜ",
        vatId: "EE102345678",
      },
    ]);

    stripe.next.refuseVatId = true;
    const refused = await setCompany(pool, stripe.gateway, {
      workspace,
      companyName: "Other OÜ",
      vatId: "EE1",
    });
    assert.equal(refused.ok, false);
    const account = await readAccount(pool, workspace.id);
    assert.equal(account.companyName, "Põhjala Rehvid OÜ");
    assert.equal(account.vatId, "EE102345678");
    assert.equal(
      companyDetails.safeParse({ companyName: "", vatId: "US123" }).success,
      false,
    );
  });

  const charge = (workspaceId: string, month: string, netCents: number) =>
    recordCharge(pool, "deploy", {
      workspaceId,
      key: `period:${randomUUID()}`,
      month,
      lines: [{ description: "CX33 server in Falkenstein", netCents }],
    });

  test("a month is invoiced once, also after a crash, and a late charge waits for the next one", async () => {
    const { stripe, workspace } = await withCard();
    const withoutCard = await newWorkspace();
    await charge(workspace.id, "2026-11", 899);
    await charge(workspace.id, "2026-11", 483);
    await charge(workspace.id, "2026-12", 100);
    await charge(withoutCard.id, "2026-11", 500);
    const run = (date: string) =>
      runMonthlyInvoices(pool, stripe.gateway, new Date(date));

    await run("2026-12-01T23:00:00Z");
    assert.equal(stripe.invoices.size, 0);

    const silenced = console.error;
    console.error = () => {};
    stripe.next.failFinalize = true;
    await run("2026-12-02T00:00:00Z");
    console.error = silenced;
    await run("2026-12-02T00:15:00Z");
    await charge(workspace.id, "2026-11", 7);
    await run("2026-12-02T00:30:00Z");
    assert.equal(stripe.invoices.size, 1);
    const [invoice] = stripe.invoices.values();
    assert.equal(invoice?.chargesItself, true);
    assert.deepEqual(
      invoice?.lines.map((line) => line.netCents).sort(),
      [483, 899],
    );

    await run("2027-01-02T00:00:00Z");
    const invoices = await listInvoices(pool, workspace.id);
    assert.deepEqual(
      invoices.map(({ month, netCents, totalCents, status }) => ({
        month,
        netCents,
        totalCents,
        status,
      })),
      [
        { month: "2026-12", netCents: 107, totalCents: 133, status: "open" },
        { month: "2026-11", netCents: 1382, totalCents: 1714, status: "open" },
      ],
    );
    assert.deepEqual(await listInvoices(pool, withoutCard.id), []);

    const id = invoices[1]!.id;
    assert.equal((await readInvoice(pool, workspace.id, id))?.totalCents, 1714);
    assert.equal(await readInvoice(pool, withoutCard.id, id), null);
  });

  test("an unpaid month marks the workspace until every month is paid", async () => {
    const { stripe, workspace } = await withCard();
    await charge(workspace.id, "2026-10", 899);
    await runMonthlyInvoices(
      pool,
      stripe.gateway,
      new Date("2026-11-02T00:00:00Z"),
    );
    await charge(workspace.id, "2026-11", 899);
    await runMonthlyInvoices(
      pool,
      stripe.gateway,
      new Date("2026-12-02T00:00:00Z"),
    );
    const [first, second] = [...stripe.invoices.keys()] as [string, string];
    const send = (
      type: "invoice_paid" | "invoice_payment_failed",
      stripeInvoiceId: string,
    ) => applyBillingEvent(pool, stripe.gateway, { type, stripeInvoiceId });
    const state = async () => {
      const account = await readAccount(pool, workspace.id);
      return [account.cardStatus, account.pastDueSince !== null];
    };

    await send("invoice_payment_failed", first);
    await send("invoice_payment_failed", second);
    assert.deepEqual(await state(), ["failed", true]);
    await send("invoice_paid", first);
    assert.deepEqual(await state(), ["failed", true]);
    await send("invoice_paid", second);
    await send("invoice_payment_failed", second);
    assert.deepEqual(await state(), ["active", false]);
  });

  test("a purchase is paid once, and a failed one leaves nothing to pay", async () => {
    const { stripe, workspace } = await withCard();
    const ask = async (data: PurchaseRequest, signedWith = secret) => {
      const response = await handlePurchaseRequest(
        new Request("http://account.test/api/billing/purchases", {
          method: "POST",
          body: signBillingMessage(signedWith, "purchase", "deploy", data),
        }),
        { pool, apps: [{ app: "deploy", secret }], gateway: stripe.gateway },
      );
      return { status: response.status, body: await response.json() };
    };
    const pay = (
      key: string,
      session: "on_session" | "off_session" = "off_session",
    ) =>
      ask({
        type: "pay",
        workspaceId: workspace.id,
        key: `${workspace.id}:${key}`,
        description: "pohjala.ee, 1 year",
        netCents: 1249,
        session,
      });

    assert.equal(
      (
        await ask(
          {
            type: "refund",
            workspaceId: workspace.id,
            invoiceId: randomUUID(),
          },
          `${secret}x`,
        )
      ).status,
      401,
    );

    const [paid, again] = [await pay("one"), await pay("one")];
    assert.equal(paid.body.ok, true);
    assert.equal(paid.body.invoice.totalCents, 1549);
    assert.deepEqual(again.body, paid.body);
    assert.equal(stripe.invoices.size, 1);

    stripe.next.payment = "failed";
    assert.equal((await pay("two")).body.reason, "declined");
    stripe.next.payment = "succeeded";
    assert.equal((await pay("two")).body.ok, true);
    assert.deepEqual(
      [...stripe.invoices.values()].map((invoice) => invoice.payment),
      ["succeeded", "void", "succeeded"],
    );

    stripe.next.payment = "requires_action";
    const waiting = await pay("three", "on_session");
    assert.equal(waiting.body.reason, "needs_authentication");
    assert.match(waiting.body.invoice.clientSecret, /_secret$/);
    const cancel = async (key: string) =>
      (
        await ask({
          type: "void",
          workspaceId: workspace.id,
          key: `${workspace.id}:${key}`,
        })
      ).body;
    assert.deepEqual(await cancel("three"), { status: "void" });
    assert.deepEqual(await cancel("never-paid"), { status: "void" });
    assert.deepEqual(await cancel("one"), {
      status: "paid",
      invoiceId: paid.body.invoice.id,
    });

    stripe.next.hasBillingAddress = false;
    assert.equal((await pay("four")).body.reason, "no_billing_address");

    const refund = { type: "refund" as const, workspaceId: workspace.id };
    const invoiceId = paid.body.invoice.id as string;
    const refunded = await ask({ ...refund, invoiceId });
    assert.deepEqual(await ask({ ...refund, invoiceId }), refunded);

    assert.deepEqual(
      (await listInvoices(pool, workspace.id)).map((row) => row.status).sort(),
      ["paid", "refunded"],
    );
    const account = await readAccount(pool, workspace.id);
    assert.deepEqual(
      [account.cardStatus, account.pastDueSince],
      ["active", null],
    );
  });
});
