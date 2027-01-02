import { randomUUID } from "node:crypto";
import type { BillingInvoice } from "@soroi/suite/billing";
import type {
  ChargeGateway,
  StripeGateway,
} from "~/features/billing/server/stripe";
import type { Actor } from "~/features/operations/operations";
import type { Db } from "~/platform/db";
import type { TRPCContext } from "~/platform/trpc";
import { signBillingMessage } from "@soroi/suite/billing";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod/v4";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { AuditEvent } from "~/features/audit/server/schema";
import { createFakeChargeGateway } from "~/features/billing/server/fake-charges";
import {
  BillingPeriod,
  UsageInterval,
  WorkspaceBilling,
} from "~/features/billing/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;

// Billing reads the server env when it loads. These values let the file run without a .env file.
function setTestEnv(url: string) {
  process.env.POSTGRES_URL ??= url;
  // Vite sets BASE_URL to "/" in tests.
  if (!process.env.BASE_URL?.startsWith("http")) {
    process.env.BASE_URL = "http://localhost:3000";
  }
  process.env.AUTH_SECRET ??= "test-auth-secret-0123456789-0123456789";
  process.env.ENCRYPTION_KEYS ??=
    "v1:AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=";
}

// The modules load only when the database tests run, because they read the env.
async function loadModules() {
  return {
    ledger: await import("~/features/billing/server/ledger"),
    service: await import("~/features/billing/server/service"),
    invoicing: await import("~/features/billing/server/invoicing"),
    webhook: await import("~/features/billing/server/webhook"),
    unpaid: await import("~/features/billing/server/unpaid-policy"),
    workspaceBilling:
      await import("~/features/billing/server/workspace-billing"),
    operations: await import("~/features/operations/server/service"),
    defineOperation:
      await import("~/features/operations/server/define-operation"),
    guards: await import("~/features/operations/server/guards"),
    registry: await import("~/features/operations/server/registry"),
    workspaces: await import("~/features/workspaces/server/service"),
    cards: await import("~/features/billing/server/cards"),
    accountInvoice: await import("~/features/billing/server/account-invoice"),
    accountSummary: await import("~/features/billing/server/account-summary"),
    router: await import("~/features/billing/server/router"),
    trpc: await import("~/platform/trpc"),
  };
}

type Modules = Awaited<ReturnType<typeof loadModules>>;

function fakeGateway() {
  const invoices: Parameters<StripeGateway["createInvoice"]>[0][] = [];
  const businessDetails: {
    customerId: string;
    name: string;
    vatId: string | null;
  }[] = [];
  let failNextInvoice = false;
  let refuseNextVatId = false;
  const gateway: StripeGateway = {
    ...createFakeChargeGateway().gateway,
    createCustomer: ({ workspaceId }) =>
      Promise.resolve({ id: `cus_${workspaceId}` }),
    createSetupIntent: () => Promise.resolve({ clientSecret: "seti_secret" }),
    latestCard: () =>
      Promise.resolve({
        paymentMethodId: "pm_new",
        brand: "visa",
        last4: "4242",
      }),
    card: (paymentMethodId) =>
      Promise.resolve({ paymentMethodId, brand: "visa", last4: "4242" }),
    makeDefaultCard: () => Promise.resolve(),
    createInvoice: (request) => {
      if (failNextInvoice) {
        failNextInvoice = false;
        return Promise.reject(new Error("Stripe timed out"));
      }
      invoices.push(request);
      return Promise.resolve({
        id: `in_${request.idempotencyKey}`,
        hostedInvoiceUrl: `https://invoice.stripe.test/${request.idempotencyKey}`,
        status: "open",
      });
    },
    setBusinessDetails: (customerId, { name, vatId }) => {
      if (refuseNextVatId) {
        refuseNextVatId = false;
        return Promise.resolve({
          ok: false,
          reason: "invalid_vat_id",
          message: "This VAT ID does not have the right format.",
        });
      }
      businessDetails.push({ customerId, name, vatId });
      return Promise.resolve({
        ok: true,
        verification: vatId ? "pending" : null,
      });
    },
  };
  return {
    gateway,
    invoices,
    businessDetails,
    failNext: () => {
      failNextInvoice = true;
    },
    refuseNextVatId: () => {
      refuseNextVatId = true;
    },
  };
}

const serverLine = {
  kind: "server" as const,
  label: "CX23 server in Falkenstein",
  quantity: 1,
  hourlyMillicents: 744,
  monthlyCents: 539,
};

describe.skipIf(!databaseUrl)("billing (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  let m: Modules;

  beforeAll(async () => {
    setTestEnv(databaseUrl ?? "");
    m = await loadModules();
  });

  afterAll(async () => {
    if (workspaceIds.length > 0) {
      await db.delete(Workspace).where(inArray(Workspace.id, workspaceIds));
    }
    if (userIds.length > 0) {
      await identityPeople.deleteTestIdentity({ userIds: userIds });
    }
    await pool.end();
  });

  async function createMember() {
    const id = randomUUID();
    await identityPeople.createTestPerson({
      id,
      name: "Billing test",
      email: `${id}@example.test`,
    });
    userIds.push(id);
    const workspace = await identityPeople.createTestWorkspace(db, {
      id,
      name: "Billing test",
    });
    workspaceIds.push(workspace.id);
    return {
      userId: id,
      workspace,
      actor: { type: "user", userId: id } as Actor,
    };
  }

  const ref = () => `test-${randomUUID()}:server:1`;

  it("opens, re-opens idempotently, changes and closes usage", async () => {
    const { workspace } = await createMember();
    const resourceRef = ref();
    const start = new Date("2026-10-10T10:00:00Z");
    const opened = await m.ledger.openUsage(db, {
      workspaceId: workspace.id,
      resourceRef,
      line: serverLine,
      at: start,
    });
    const again = await m.ledger.openUsage(db, {
      workspaceId: workspace.id,
      resourceRef,
      line: serverLine,
    });
    expect(again.id).toBe(opened.id);

    const resizedAt = new Date("2026-10-20T00:00:00Z");
    const resized = await m.ledger.changeUsage(db, {
      workspaceId: workspace.id,
      resourceRef,
      line: {
        ...serverLine,
        label: "CX33 server",
        hourlyMillicents: 1500,
        monthlyCents: 1000,
      },
      at: resizedAt,
    });
    expect(resized.id).not.toBe(opened.id);
    const rows = await db
      .select()
      .from(UsageInterval)
      .where(eq(UsageInterval.resourceRef, resourceRef));
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === opened.id)?.endedAt).toEqual(
      resizedAt,
    );

    const now = new Date("2026-10-25T00:00:00Z");
    const mtd = await m.ledger.monthToDate(db, workspace.id, now);
    // 230 h * 744 = 171.12 -> 172, then 120 h * 1500 = 180. One line per resource.
    expect(mtd.lines).toHaveLength(1);
    expect(mtd.totalCents).toBe(352);
    const projected = await m.ledger.projectedMonth(db, workspace.id, now);
    // The new size runs to the month end: 288 h * 1500 = 432. Total 604, under the 1000 cap.
    expect(projected.totalCents).toBe(604);

    const closed = await m.ledger.closeUsage(db, {
      workspaceId: workspace.id,
      resourceRef,
      at: now,
    });
    expect(closed?.endedAt).toEqual(now);
    expect(
      await m.ledger.closeUsage(db, { workspaceId: workspace.id, resourceRef }),
    ).toBeNull();
    // The other workspace cannot open the same resource while it is open elsewhere.
    await m.ledger.openUsage(db, {
      workspaceId: workspace.id,
      resourceRef,
      line: serverLine,
    });
    const other = await createMember();
    await expect(
      m.ledger.openUsage(db, {
        workspaceId: other.workspace.id,
        resourceRef,
        line: serverLine,
      }),
    ).rejects.toThrow(/another workspace/);
  });

  it("invoices a finished month once, even when run twice or after a failure", async () => {
    const { workspace } = await createMember();
    const customerId = `cus_${workspace.id}`;
    await m.workspaceBilling.updateWorkspaceBilling(db, workspace.id, {
      stripeCustomerId: customerId,
      cardStatus: "active",
    });
    await m.ledger.openUsage(db, {
      workspaceId: workspace.id,
      resourceRef: ref(),
      line: serverLine,
      at: new Date("2026-09-20T00:00:00Z"),
    });
    const fake = fakeGateway();
    const now = new Date("2026-10-02T08:00:00Z");
    const mine = () =>
      fake.invoices.filter((invoice) => invoice.customerId === customerId);

    fake.failNext();
    await m.invoicing.runMonthlyInvoicing(db, fake.gateway, now);
    expect(mine()).toHaveLength(0);
    await m.invoicing.runMonthlyInvoicing(db, fake.gateway, now);
    await m.invoicing.runMonthlyInvoicing(db, fake.gateway, now);
    expect(mine()).toHaveLength(1);

    const [period] = await db
      .select()
      .from(BillingPeriod)
      .where(eq(BillingPeriod.workspaceId, workspace.id));
    // 11 days * 24 h * 744 = 196.4 -> 197.
    expect(period).toMatchObject({
      month: "2026-09",
      status: "open",
      totalCents: 197,
      stripeInvoiceId: `in_dokkr-period-${period?.id}`,
    });
    expect(mine()[0]).toMatchObject({
      currency: "eur",
      lines: [{ description: "CX23 server in Falkenstein", amountCents: 197 }],
      idempotencyKey: `dokkr-period-${period?.id}`,
    });

    const overview = await m.service.getBillingOverview(db, workspace.id, now);
    expect(overview.invoices).toEqual([
      expect.objectContaining({ month: "2026-09", totalCents: 197 }),
    ]);
  });

  it("records an empty month without a Stripe invoice", async () => {
    const { workspace } = await createMember();
    await m.workspaceBilling.updateWorkspaceBilling(db, workspace.id, {
      stripeCustomerId: `cus_${workspace.id}`,
    });
    // Free resource: zero price.
    await m.ledger.openUsage(db, {
      workspaceId: workspace.id,
      resourceRef: `test-${randomUUID()}:primary_ipv6:1`,
      line: {
        ...serverLine,
        kind: "primary_ipv6",
        hourlyMillicents: 0,
        monthlyCents: 0,
      },
      at: new Date("2026-09-01T00:00:00Z"),
    });
    const fake = fakeGateway();
    await m.invoicing.runMonthlyInvoicing(
      db,
      fake.gateway,
      new Date("2026-10-02T00:00:00Z"),
    );
    expect(
      fake.invoices.filter(
        (invoice) => invoice.customerId === `cus_${workspace.id}`,
      ),
    ).toHaveLength(0);
    const [period] = await db
      .select()
      .from(BillingPeriod)
      .where(eq(BillingPeriod.workspaceId, workspace.id));
    expect(period?.status).toBe("empty");
  });

  describe("guards through planOperation", () => {
    async function setup() {
      const buy = m.defineOperation.defineOperation({
        name: "test.billing.buy",
        description: "Test operation.",
        input: z.object({
          cents: z.number().int(),
          serverType: z.string(),
        }),
        plan: (_ctx, input) =>
          Promise.resolve({
            summary: "Create server",
            effects: [`Create server (${input.serverType})`],
            destructive: false,
            paid: true,
            cost: {
              lines: [{ label: "Server", monthlyCents: input.cents }],
              monthlyCents: input.cents,
            },
            quota: { servers: 1, serverType: input.serverType },
            subject: { type: "workspace", id: null, label: "test" },
          }),
        execute: () => Promise.resolve({ ok: true }),
      });
      const deps = {
        registry: m.registry.createRegistry([buy]),
        guards: m.guards.billingGuards,
      };
      const member = await createMember();
      const plan = (cents: number, serverType = "cx23") =>
        m.operations.planOperation(
          db,
          {
            workspace: member.workspace,
            actor: member.actor,
            operation: "test.billing.buy",
            input: { cents, serverType },
          },
          deps,
        );
      return { member, plan };
    }

    function decisionOf(
      result: Awaited<ReturnType<Modules["operations"]["planOperation"]>>,
    ) {
      if (!result.ok) throw new Error(result.message);
      return result.decision;
    }

    it("blocks a paid plan without a card", async () => {
      const { plan } = await setup();
      expect(decisionOf(await plan(539))).toEqual({
        outcome: "reject",
        reason: "Add a card first. Paid resources need a card in Billing.",
      });
    });

    it("allows a paid plan under the cap and blocks one over it", async () => {
      const { member, plan } = await setup();
      await m.workspaceBilling.updateWorkspaceBilling(db, member.workspace.id, {
        cardStatus: "active",
        spendCapCents: 1000,
      });
      expect(decisionOf(await plan(539))).toEqual({ outcome: "confirm" });
      // Any running hour reaches the monthly price, so the projection is 539 whatever the date.
      await m.ledger.openUsage(db, {
        workspaceId: member.workspace.id,
        resourceRef: ref(),
        line: { ...serverLine, hourlyMillicents: 10_000_000 },
      });
      const blocked = decisionOf(await plan(539));
      expect(blocked.outcome).toBe("reject");
      if (blocked.outcome === "reject") {
        expect(blocked.reason).toContain("over your €10.00 spend cap");
      }
    });

    it("blocks over quota and dedicated vCPU types on the starter tier", async () => {
      const { member, plan } = await setup();
      await m.workspaceBilling.updateWorkspaceBilling(db, member.workspace.id, {
        cardStatus: "active",
        spendCapCents: 50_000,
      });
      const ccx = decisionOf(await plan(100, "ccx13"));
      expect(ccx.outcome).toBe("reject");
      for (let index = 0; index < 3; index += 1) {
        await m.ledger.openUsage(db, {
          workspaceId: member.workspace.id,
          resourceRef: ref(),
          line: { ...serverLine, monthlyCents: 1, hourlyMillicents: 1 },
        });
      }
      const full = decisionOf(await plan(100));
      expect(full).toMatchObject({ outcome: "reject" });
      if (full.outcome === "reject") expect(full.reason).toContain("Quota");

      await m.service.setQuotaOverride(db, {
        workspace: member.workspace,
        override: {
          servers: 5,
          dedicatedCpu: true,
          volumeGb: null,
          managedDatabases: null,
          primaryIpv4: null,
          loadBalancers: null,
        },
        actor: { type: "operator", id: member.userId, label: "op@test" },
      });
      expect(decisionOf(await plan(100, "ccx13"))).toEqual({
        outcome: "confirm",
      });
    });
  });

  it("moves through past due, unpaid stages and back to paid with audit events", async () => {
    const { workspace } = await createMember();
    const customerId = `cus_${workspace.id}`;
    await m.workspaceBilling.updateWorkspaceBilling(db, workspace.id, {
      stripeCustomerId: customerId,
      cardStatus: "active",
    });
    const [period] = await db
      .insert(BillingPeriod)
      .values({
        workspaceId: workspace.id,
        month: "2026-09",
        status: "open",
        totalCents: 500,
        lines: [],
        stripeInvoiceId: `in_${workspace.id}`,
      })
      .returning();
    const failedAt = new Date("2026-10-01T00:00:00Z");
    const event = {
      invoiceId: `in_${workspace.id}`,
      billingPeriodId: period?.id ?? null,
      customerId,
      oneOff: false,
    };
    await m.webhook.handleBillingEvent(
      db,
      { type: "invoice_payment_failed", ...event },
      { gateway: null, now: failedAt },
    );
    let billing = await m.service.getWorkspaceBilling(db, workspace.id);
    expect(billing).toMatchObject({
      paymentState: "past_due",
      cardStatus: "failed",
      pastDueSince: failedAt,
      unpaidStage: "past_due",
    });
    expect(
      await m.service.checkPlanSpendCap(db, workspace.id, {
        paid: true,
        cost: { monthlyCents: 1 },
      }),
    ).toMatchObject({ ok: false });

    await m.unpaid.applyUnpaidPolicy(db, new Date("2026-10-16T00:00:00Z"));
    billing = await m.service.getWorkspaceBilling(db, workspace.id);
    expect(billing).toMatchObject({
      unpaidStage: "power_off",
      paymentState: "suspended",
    });
    expect(await m.service.workspacesDueForPowerOff(db)).toContain(
      workspace.id,
    );
    expect(await m.service.workspacesDueForDeletion(db)).not.toContain(
      workspace.id,
    );

    await m.webhook.handleBillingEvent(
      db,
      { type: "invoice_paid", ...event, hostedInvoiceUrl: "https://x.test/1" },
      { gateway: null, now: new Date("2026-10-17T00:00:00Z") },
    );
    billing = await m.service.getWorkspaceBilling(db, workspace.id);
    expect(billing).toMatchObject({
      paymentState: "ok",
      pastDueSince: null,
      unpaidStage: "none",
      cardStatus: "active",
    });
    expect((await m.service.getQuotaStatus(db, workspace.id)).tier).toBe(
      "established",
    );

    const events = await db
      .select({ type: AuditEvent.type, changes: AuditEvent.changes })
      .from(AuditEvent)
      .where(eq(AuditEvent.workspaceId, workspace.id));
    expect(events.map((entry) => entry.type).sort()).toEqual([
      "billing.invoice_failed",
      "billing.invoice_paid",
      "billing.unpaid_stage_changed",
      "billing.unpaid_stage_changed",
      "billing.unpaid_stage_changed",
    ]);
  });

  it("stores the card from a signed setup_intent.succeeded webhook", async () => {
    const { workspace } = await createMember();
    const customerId = `cus_${workspace.id}`;
    await m.workspaceBilling.updateWorkspaceBilling(db, workspace.id, {
      stripeCustomerId: customerId,
    });
    const secret = "whsec_db_test";
    const rawBody = JSON.stringify({
      id: "evt_1",
      object: "event",
      type: "setup_intent.succeeded",
      data: {
        object: {
          id: "seti_1",
          object: "setup_intent",
          customer: customerId,
          payment_method: "pm_card_1",
        },
      },
    });
    const fake = fakeGateway();
    expect(
      await m.webhook.handleStripeWebhook(
        db,
        { rawBody, signature: "t=1,v1=bad" },
        { secret, gateway: fake.gateway },
      ),
    ).toEqual({ status: 400, error: "Invalid signature." });
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload: rawBody,
      secret,
    });
    expect(
      await m.webhook.handleStripeWebhook(
        db,
        { rawBody, signature },
        { secret, gateway: fake.gateway },
      ),
    ).toEqual({ status: 200, handled: true });
    expect(await m.service.getWorkspaceBilling(db, workspace.id)).toMatchObject(
      {
        cardStatus: "active",
        cardBrand: "visa",
        cardLast4: "4242",
        stripePaymentMethodId: "pm_card_1",
      },
    );
    const added = await db
      .select()
      .from(AuditEvent)
      .where(
        and(
          eq(AuditEvent.workspaceId, workspace.id),
          eq(AuditEvent.type, "billing.card_added"),
        ),
      );
    expect(added).toHaveLength(1);
  });

  it("lets a user raise the cap only up to the ceiling", async () => {
    const { workspace, userId } = await createMember();
    const actor = { type: "user" as const, id: userId, label: null };
    expect(
      await m.service.setSpendCap(db, {
        workspace,
        spendCapCents: 60_000,
        actor,
      }),
    ).toMatchObject({ ok: false, reason: "above_ceiling" });
    const raised = await m.service.setSpendCap(db, {
      workspace,
      spendCapCents: 20_000,
      actor,
    });
    expect(raised).toMatchObject({ ok: true });
    const [row] = await db
      .select()
      .from(WorkspaceBilling)
      .where(eq(WorkspaceBilling.workspaceId, workspace.id));
    expect(row?.spendCapCents).toBe(20_000);
    const [event] = await db
      .select({ changes: AuditEvent.changes })
      .from(AuditEvent)
      .where(
        and(
          eq(AuditEvent.workspaceId, workspace.id),
          eq(AuditEvent.type, "billing.spend_cap_changed"),
        ),
      );
    expect(event?.changes).toEqual({
      spendCapCents: { from: 5000, to: 20_000 },
    });
  });

  it("stores business details, sends them to Stripe with the new customer and takes the VIES answer", async () => {
    const { workspace, userId } = await createMember();
    const actor = { type: "user" as const, id: userId, label: null };
    const fake = fakeGateway();
    const saved = await m.service.setBusinessDetails(db, fake.gateway, {
      workspace,
      companyName: "Acme GmbH",
      vatId: "DE123456789",
      actor,
    });
    expect(saved).toMatchObject({
      ok: true,
      billing: { vatId: "DE123456789", vatIdStatus: null },
    });
    // No Stripe customer yet: nothing goes to Stripe.
    expect(fake.businessDetails).toEqual([]);

    await m.cards.startCardSetup(db, fake.gateway, {
      workspace,
      email: "billing@example.test",
    });
    expect(fake.businessDetails).toEqual([
      {
        customerId: `cus_${workspace.id}`,
        name: "Acme GmbH",
        vatId: "DE123456789",
      },
    ]);
    const overview = await m.service.getBillingOverview(db, workspace.id);
    expect(overview.businessDetails).toEqual({
      companyName: "Acme GmbH",
      vatId: "DE123456789",
      vatIdStatus: "pending",
    });

    // A refused VAT ID changes nothing.
    fake.refuseNextVatId();
    expect(
      await m.service.setBusinessDetails(db, fake.gateway, {
        workspace,
        companyName: "Acme GmbH",
        vatId: "DE1",
        actor,
      }),
    ).toMatchObject({ ok: false, reason: "invalid_vat_id" });
    expect((await m.service.getWorkspaceBilling(db, workspace.id)).vatId).toBe(
      "DE123456789",
    );

    // VIES answers for an older VAT ID are ignored.
    const check = (vatId: string) =>
      m.webhook.handleBillingEvent(
        db,
        {
          type: "vat_id_checked",
          customerId: `cus_${workspace.id}`,
          vatId,
          status: "verified",
        },
        { gateway: null },
      );
    await check("FR12345678901");
    expect(
      (await m.service.getWorkspaceBilling(db, workspace.id)).vatIdStatus,
    ).toBe("pending");
    await check("DE123456789");
    expect(
      (await m.service.getWorkspaceBilling(db, workspace.id)).vatIdStatus,
    ).toBe("verified");

    // Clearing both sends the workspace name and no VAT ID.
    await m.service.setBusinessDetails(db, fake.gateway, {
      workspace,
      companyName: null,
      vatId: null,
      actor,
    });
    expect(fake.businessDetails.at(-1)).toEqual({
      customerId: `cus_${workspace.id}`,
      name: workspace.name,
      vatId: null,
    });

    const events = await db
      .select({ changes: AuditEvent.changes })
      .from(AuditEvent)
      .where(
        and(
          eq(AuditEvent.workspaceId, workspace.id),
          eq(AuditEvent.type, "billing.business_details_changed"),
        ),
      )
      .orderBy(AuditEvent.createdAt);
    expect(events.map((event) => event.changes)).toEqual([
      {
        companyName: { from: null, to: "Acme GmbH" },
        vatId: { from: null, to: "DE123456789" },
      },
      {
        companyName: { from: "Acme GmbH", to: null },
        vatId: { from: "DE123456789", to: null },
      },
    ]);
  });

  it("lets only owners and admins change business details", async () => {
    const owner = await createMember();
    const member = await createMember();
    await identityPeople.addTestMember(
      owner.workspace.id,
      member.userId,
      "member",
    );
    const fake = fakeGateway();
    const createCaller = m.trpc.createCallerFactory(
      m.router.createBillingRouter({ getGateway: () => fake.gateway }),
    );
    const callerFor = (userId: string) => {
      const headers = new Headers();
      headers.set(m.trpc.WORKSPACE_HEADER, owner.workspace.id);
      const session = {
        user: {
          id: userId,
          name: "Billing test",
          email: `${userId}@example.test`,
          emailVerified: true,
        },
        session: { userId },
      } as unknown as TRPCContext["session"];
      return createCaller({ db, headers, session, connectionParams: null });
    };

    await expect(
      callerFor(member.userId).setBusinessDetails({
        companyName: "Takeover Ltd",
        vatId: "",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      callerFor(owner.userId).setBusinessDetails({
        companyName: "",
        vatId: "US123",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(
      await callerFor(owner.userId).setBusinessDetails({
        companyName: " Acme OÜ ",
        vatId: "ee 100 931 558",
      }),
    ).toEqual({ vatIdStatus: null });
    expect((await callerFor(owner.userId).overview()).businessDetails).toEqual({
      companyName: "Acme OÜ",
      vatId: "EE100931558",
      vatIdStatus: null,
    });
  });

  it("invoices one-off charges with VAT, voids off-session failures and refunds with a credit note", async () => {
    const { workspace } = await createMember();
    await m.workspaceBilling.updateWorkspaceBilling(db, workspace.id, {
      stripeCustomerId: `cus_${workspace.id}`,
      stripePaymentMethodId: "pm_test",
      cardStatus: "active",
    });
    const fake = createFakeChargeGateway();
    const charge = (
      key: string,
      session: "on_session" | "off_session",
      invoiceId: string | null = null,
    ) =>
      m.service.chargeOneOffInvoice(db, fake.gateway, {
        workspaceId: workspace.id,
        description: "launchdokkr.dev — registration, 1 year",
        amountCents: 1000,
        metadata: { orderId: key },
        idempotencyKey: key,
        invoiceId,
        session,
      });

    const paid = await charge("order-1", "off_session");
    expect(paid).toMatchObject({
      ok: true,
      invoice: { status: "succeeded", subtotalCents: 1000, taxCents: 240 },
    });
    // The same key pays nothing twice.
    expect((await charge("order-1", "off_session")).ok).toBe(true);
    expect(fake.paid()).toHaveLength(1);

    fake.setRequireAuthentication(true);
    const offSession = await charge("order-2", "off_session");
    expect(offSession).toMatchObject({
      ok: false,
      reason: "needs_authentication",
      invoice: { clientSecret: null },
    });
    const voidedId = offSession.invoice?.id ?? "";
    expect(fake.invoices.get(voidedId)?.status).toBe("void");

    const onSession = await charge("order-3", "on_session");
    expect(onSession).toMatchObject({
      ok: false,
      reason: "needs_authentication",
    });
    const waitingId = onSession.invoice?.id ?? "";
    expect(onSession.invoice?.clientSecret).toBe(`${waitingId}_secret`);
    fake.setRequireAuthentication(false);
    fake.completeAuthentication(waitingId);
    expect(await charge("order-3", "on_session", waitingId)).toMatchObject({
      ok: true,
      invoice: { id: waitingId, status: "succeeded" },
    });

    fake.setMissingTaxLocation(true);
    expect(await charge("order-4", "on_session")).toMatchObject({
      ok: false,
      reason: "no_billing_address",
    });
    fake.setMissingTaxLocation(false);

    const credited = await m.service.refundOneOffInvoice(db, fake.gateway, {
      invoiceId: waitingId,
      idempotencyKey: "refund-order-3",
      metadata: {},
    });
    expect(credited).toEqual({
      creditNoteId: `cn_${waitingId}`,
      refundedCents: 1240,
    });

    // A one-off payment failure must not start the unpaid policy.
    await m.webhook.handleBillingEvent(
      db,
      {
        type: "invoice_payment_failed",
        invoiceId: voidedId,
        billingPeriodId: null,
        customerId: `cus_${workspace.id}`,
        oneOff: true,
      },
      { gateway: null },
    );
    expect(await m.service.getWorkspaceBilling(db, workspace.id)).toMatchObject(
      { paymentState: "ok", cardStatus: "active" },
    );

    const overview = await m.service.getBillingOverview(db, workspace.id);
    const oneOff = overview.invoices.filter((row) => row.kind === "one_off");
    expect(oneOff.map((row) => row.status).sort()).toEqual([
      "paid",
      "refunded",
    ]);
    expect(oneOff[0]).toMatchObject({
      description: "launchdokkr.dev — registration, 1 year",
      totalCents: 1000,
    });
  });

  describe("summary for Soroi Account", () => {
    const secret = "test-relay-secret-0123456789-0123456789";
    const now = new Date("2026-10-11T00:00:00Z");

    async function ask(
      person: { userId: string; workspaceId: string },
      signedWith = secret,
    ) {
      const response = await m.accountSummary.handleBillingSummary(
        new Request("http://deploy.test/api/billing/summary", {
          method: "POST",
          body: signBillingMessage(
            signedWith,
            "summary",
            "deploy",
            person,
            now,
          ),
        }),
        { db, secret, now },
      );
      return {
        status: response.status,
        body: (await response.json()) as { invoices?: BillingInvoice[] },
      };
    }

    it("shows the bill to owners and admins of the workspace only", async () => {
      const { userId, workspace } = await createMember();
      const outsider = await createMember();
      const people = { admin: randomUUID(), member: randomUUID() };
      for (const [role, id] of Object.entries(people)) {
        await identityPeople.createTestPerson({ id });
        userIds.push(id);
        await identityPeople.addTestMember(
          workspace.id,
          id,
          role as "admin" | "member",
        );
      }
      const as = (id: string) => ask({ userId: id, workspaceId: workspace.id });

      expect((await as(userId)).status).toBe(200);
      expect((await as(people.admin)).status).toBe(200);
      expect(await as(people.member)).toEqual({
        status: 403,
        body: { error: "not_manager" },
      });
      expect(await as(outsider.userId)).toEqual({
        status: 403,
        body: { error: "not_member" },
      });
      expect(
        await ask({ userId, workspaceId: workspace.id }, `${secret}x`),
      ).toEqual({ status: 401, body: { error: "invalid_message" } });

      const withoutDeploy = await identityPeople.createSoroiWorkspace({
        id: userId,
        name: "Billing test",
      });
      expect(await ask({ userId, workspaceId: withoutDeploy.id })).toEqual({
        status: 404,
        body: { error: "not_enabled" },
      });

      expect(
        await db
          .select()
          .from(WorkspaceBilling)
          .where(eq(WorkspaceBilling.workspaceId, workspace.id)),
      ).toHaveLength(0);
    });

    it("shows rounded costs, and the VAT where Stripe told it, without Stripe ids", async () => {
      const { userId, workspace } = await createMember();
      await m.workspaceBilling.updateWorkspaceBilling(db, workspace.id, {
        stripeCustomerId: `cus_${workspace.id}`,
        stripePaymentMethodId: "pm_secret",
        cardStatus: "active",
        cardBrand: "visa",
        cardLast4: "4242",
        companyName: "Põhjala Rehvid OÜ",
        vatId: "EE102345678",
        vatIdStatus: "verified",
      });
      await m.ledger.openUsage(db, {
        workspaceId: workspace.id,
        resourceRef: ref(),
        line: serverLine,
        at: new Date("2026-10-10T00:00:00Z"),
      });
      await db.insert(BillingPeriod).values({
        workspaceId: workspace.id,
        month: "2026-09",
        status: "open",
        totalCents: 612,
        lines: [],
      });
      const paid = await m.service.chargeOneOffInvoice(
        db,
        createFakeChargeGateway().gateway,
        {
          workspaceId: workspace.id,
          description: "pohjala.ee, 1 year",
          amountCents: 1249,
          metadata: {},
          idempotencyKey: `order-${workspace.id}`,
          invoiceId: null,
          session: "off_session",
        },
      );
      expect(paid.ok).toBe(true);

      const { body } = await ask({ userId, workspaceId: workspace.id });
      expect(body).toMatchObject({
        card: { status: "active", brand: "visa", last4: "4242" },
        company: {
          name: "Põhjala Rehvid OÜ",
          vatId: "EE102345678",
          vatIdStatus: "verified",
        },
        pastDueSince: null,
        monthToDateCents: 18,
        projectedMonthCents: 393,
      });
      expect(body.invoices).toHaveLength(2);
      expect(body.invoices).toContainEqual(
        expect.objectContaining({
          description: "pohjala.ee, 1 year",
          month: null,
          status: "paid",
          netCents: 1249,
          taxCents: 300,
        }),
      );
      expect(body.invoices).toContainEqual(
        expect.objectContaining({
          month: "2026-09",
          status: "open",
          netCents: 612,
          taxCents: null,
        }),
      );
      expect(JSON.stringify(body)).not.toMatch(/cus_|pm_|in_fake/);
    });

    it("opens an invoice with its lines and VAT, only for managers of its workspace", async () => {
      const { userId, workspace } = await createMember();
      const outsider = await createMember();
      const memberId = randomUUID();
      await identityPeople.createTestPerson({ id: memberId });
      userIds.push(memberId);
      await identityPeople.addTestMember(workspace.id, memberId, "member");
      await m.workspaceBilling.updateWorkspaceBilling(db, workspace.id, {
        stripeCustomerId: `cus_${workspace.id}`,
        stripePaymentMethodId: "pm_1",
        cardStatus: "active",
      });
      const { gateway } = createFakeChargeGateway();
      await m.service.chargeOneOffInvoice(db, gateway, {
        workspaceId: workspace.id,
        description: "pohjala.ee, 1 year",
        amountCents: 1249,
        metadata: {},
        idempotencyKey: `order-${workspace.id}`,
        invoiceId: null,
        session: "off_session",
      });
      const [notSent] = await db
        .insert(BillingPeriod)
        .values({
          workspaceId: workspace.id,
          month: "2026-09",
          status: "pending",
          totalCents: 612,
          lines: [],
        })
        .returning({ id: BillingPeriod.id });
      const { body } = await ask({ userId, workspaceId: workspace.id });
      const paid = body.invoices?.find((invoice) => invoice.hasDocument);
      expect(body.invoices).toHaveLength(2);

      async function open(
        id: string,
        workspaceId: string,
        invoiceId: string | undefined,
        invoices: ChargeGateway = gateway,
      ) {
        const response = await m.accountInvoice.handleBillingInvoice(
          new Request("http://deploy.test/api/billing/invoice", {
            method: "POST",
            body: signBillingMessage(
              secret,
              "invoice",
              "deploy",
              { userId: id, workspaceId, invoiceId },
              now,
            ),
          }),
          { db, secret, now, invoices },
        );
        return {
          status: response.status,
          body: (await response.json()) as unknown,
        };
      }

      expect(await open(userId, workspace.id, paid?.id)).toMatchObject({
        status: 200,
        body: {
          status: "paid",
          month: null,
          lines: [{ description: "pohjala.ee, 1 year", netCents: 1249 }],
          netCents: 1249,
          taxes: [{ percent: 24, cents: 300 }],
          totalCents: 1549,
        },
      });
      expect((await open(memberId, workspace.id, paid?.id)).status).toBe(403);
      const missing = { status: 404, body: { error: "no_invoice" } };
      expect(
        await open(outsider.userId, outsider.workspace.id, paid?.id),
      ).toEqual(missing);
      expect(await open(userId, workspace.id, notSent?.id)).toEqual(missing);
    });
  });
});
