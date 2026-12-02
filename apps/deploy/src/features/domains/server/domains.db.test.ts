import type {
  DomainDeps,
  DomainEmail,
} from "~/features/domains/server/domain-deps";
import type { OperationsDeps } from "~/features/operations/server/service";
import type { Registrar } from "~/providers/registrar/capabilities";
import { beforeAll, describe, expect, it } from "vitest";
import { createFakeChargeGateway } from "~/features/billing/server/fake-charges";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import {
  createFakeInwx,
  createFakePorkbun,
} from "~/providers/registrar/fake-registrar";

const databaseUrl = process.env.TEST_DATABASE_URL;
const DAY_MS = 24 * 60 * 60 * 1000;

describe.skipIf(!databaseUrl)("domain buying (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  const clock = { now: new Date("2026-10-30T12:00:00Z") };
  const porkbun = createFakePorkbun(() => clock.now);
  const inwx = createFakeInwx(() => clock.now);
  const charges = createFakeChargeGateway();
  const emails: DomainEmail[] = [];
  // .ee: whether the zone existed when the registrar was asked to register.
  const zoneAtRegister: boolean[] = [];
  let counter = 0;
  const label = () => `dokkr${Date.now().toString(36)}${(counter += 1)}`;

  let deps: DomainDeps | null = null;
  let operationsDeps: OperationsDeps | null = null;
  let modules: Awaited<ReturnType<typeof load>> | null = null;

  async function load() {
    return {
      service: await import("~/features/domains/server/service"),
      renewals: await import("~/features/domains/server/renewals"),
      balance: await import("~/features/domains/server/balance-monitor"),
      webhook: await import("~/features/domains/server/porkbun-webhook"),
      payment: await import("~/features/domains/server/plan-payment"),
      transfer: await import("~/features/domains/server/transfer"),
      stash: await import("~/features/domains/server/auth-code-stash"),
      abandoned: await import("~/features/domains/server/abandoned-orders"),
      schema: await import("~/features/domains/server/schema"),
      billingSchema: await import("~/features/billing/server/schema"),
      dnsService: await import("~/features/dns/server/service"),
      signature: await import("~/providers/porkbun/webhook-signature"),
    };
  }

  function need<T>(value: T | null): T {
    if (value === null) throw new Error("Test setup did not run.");
    return value;
  }

  beforeAll(async () => {
    modules = await load();
    modules.service.clearCatalogCache();
    const { cloudDeps, deps: edgeDeps } = t.get();
    const dnsService = modules.dnsService;
    const watchedInwx: Registrar = {
      ...inwx.registrar,
      register: async (request) => {
        zoneAtRegister.push(
          (await dnsService.findOverlappingZone(t.get().db, request.domain)) !==
            null,
        );
        return inwx.registrar.register(request);
      },
    };
    deps = {
      cloud: cloudDeps,
      registrars: () =>
        Promise.resolve({ porkbun: porkbun.registrar, inwx: watchedInwx }),
      charges: () => Promise.resolve(charges.gateway),
      config: () =>
        Promise.resolve({
          pricing: { usdEurRate: 0.93, markupPct: 15, fixedCents: 200 },
          yearlyCapCents: 30_000,
          lowBalanceEurCents: 10_000,
          operatorEmails: ["ops@dokkr.test"],
          porkbunWebhookSecret: "whsec_test",
          baseUrl: "http://dokkr.test",
        }),
      sendEmail: (email) => {
        emails.push(email);
        return Promise.resolve();
      },
      now: () => clock.now,
    };
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createDnsOperations } =
      await import("~/features/dns/server/operations");
    const { createDomainOperations } =
      await import("~/features/domains/server/operations");
    const { createServerCatalog } =
      await import("~/features/servers/server/catalog");
    const { createServerOperations } =
      await import("~/features/servers/server/operations");
    const { createProjectOperations } =
      await import("~/features/projects/server/operations");
    const serverDeps = {
      ...cloudDeps,
      catalog: createServerCatalog({ providers: cloudDeps.providers }),
    };
    operationsDeps = {
      registry: createRegistry([
        ...Object.values(createDnsOperations(cloudDeps)),
        ...Object.values(createDomainOperations(deps)),
        ...Object.values(createServerOperations(serverDeps)),
        createProjectOperations(serverDeps).setup,
      ]),
      guards: edgeDeps.guards,
    };
  });

  const contactFor = (overrides: Record<string, unknown> = {}) => ({
    kind: "person" as const,
    name: "Mari Maasikas",
    organisation: null,
    email: "mari@example.ee",
    phone: "+372.5551234",
    street: "Pikk 1",
    city: "Tallinn",
    postalCode: "10123",
    state: null,
    country: "EE",
    registryCode: "38001010000",
    vatNumber: null,
    ...overrides,
  });

  async function buyer(
    options: { contact?: Record<string, unknown> | null } = {},
  ) {
    const { db } = t.get();
    const { service, billingSchema } = need(modules);
    const member = await t.createMember();
    await db.insert(billingSchema.WorkspaceBilling).values({
      workspaceId: member.workspace.id,
      stripeCustomerId: `cus_${member.workspace.id}`,
      stripePaymentMethodId: "pm_test",
      cardStatus: "active",
      spendCapCents: 50_000,
      capCeilingCents: 50_000,
    });
    if (options.contact !== null) {
      await service.saveDomainContact(db, {
        workspace: member.workspace,
        contact: contactFor(options.contact),
        actor: { type: "user", id: member.user.id, label: null },
      });
    }
    return member;
  }

  type Member = Awaited<ReturnType<typeof buyer>>;

  async function plan(member: Member, operation: string, input: unknown) {
    const { db, operations } = t.get();
    const planned = await operations.planOperation(
      db,
      { workspace: member.workspace, actor: member.actor, operation, input },
      need(operationsDeps),
    );
    if (!planned.ok) throw new Error(planned.message);
    return planned;
  }

  async function execute(member: Member, planId: string) {
    const { db, operations } = t.get();
    const approved = await operations.approvePlan(db, {
      planId,
      workspace: member.workspace,
      user: member.user,
    });
    if (!approved.ok && approved.reason !== "not_pending") {
      throw new Error(approved.message);
    }
    return operations.executePlan(
      db,
      { planId, workspace: member.workspace, actor: member.actor },
      need(operationsDeps),
    );
  }

  async function ordersOf(workspaceId: string) {
    const { db, drizzle } = t.get();
    const { schema } = need(modules);
    return db
      .select()
      .from(schema.DomainOrder)
      .where(drizzle.eq(schema.DomainOrder.workspaceId, workspaceId));
  }

  async function oneOffInvoicesOf(workspaceId: string) {
    const { db, drizzle } = t.get();
    const { billingSchema } = need(modules);
    return db
      .select()
      .from(billingSchema.OneOffInvoice)
      .where(drizzle.eq(billingSchema.OneOffInvoice.workspaceId, workspaceId));
  }

  async function registrationOf(name: string) {
    const registration = await need(modules).service.findRegistrationByName(
      t.get().db,
      name,
    );
    if (!registration) throw new Error(`No registration for ${name}.`);
    return registration;
  }

  it("plans a purchase with the price now, the renewal, and the notices", async () => {
    const member = await buyer();
    const domain = `${label()}.app`;
    const { plan: planned, decision } = await plan(member, "domain.purchase", {
      domain,
    });
    expect(decision).toEqual({ outcome: "confirm" });
    // $14.71 × 0.93 × 1.15 = 15.732… → €15.74 + €2.00.
    expect(planned.cost).toEqual({
      lines: [
        { label: `${domain}, first year`, monthlyCents: 0, oneOffCents: 1774 },
      ],
      monthlyCents: 0,
      oneOffCents: 1774,
    });
    expect(planned.paid).toBe(true);
    expect(planned.effects).toEqual(
      expect.arrayContaining([
        `Register ${domain} for 1 year in Mari Maasikas's name, €17.74 now`,
        "Prices exclude VAT. VAT is added at checkout based on your billing address.",
        "It renews every year at €17.74 unless you turn auto-renew off",
        expect.stringContaining("non-refundable"),
        expect.stringContaining("within 15 days"),
      ]),
    );
  });

  it("refuses premium names, missing owner details and owners .eu does not allow", async () => {
    const member = await buyer();
    await expect(
      plan(member, "domain.purchase", { domain: `premium${label()}.com` }),
    ).rejects.toThrow(/premium name/);
    await expect(
      plan(member, "domain.purchase", { domain: `taken${label()}.com` }),
    ).rejects.toThrow(/already registered/);
    const nobody = await buyer({ contact: null });
    await expect(
      plan(nobody, "domain.purchase", { domain: `${label()}.com` }),
    ).rejects.toThrow(/owner's details first/);
    const american = await buyer({ contact: { country: "US" } });
    await expect(
      plan(american, "domain.purchase", { domain: `${label()}.eu` }),
    ).rejects.toThrow(/EU or EEA/);
  });

  it("charges, creates the zone, registers, sets Hetzner's nameservers and goes active", async () => {
    const member = await buyer();
    const domain = `${label()}.com`;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    const executed = await execute(member, planned.id);
    if (!executed.ok) throw new Error(executed.message);
    expect(executed.result).toMatchObject({
      name: domain,
      purchased: true,
      nameserversSet: true,
    });

    const [order] = await ordersOf(member.workspace.id);
    expect(order).toMatchObject({
      status: "active",
      amountCents: 1386,
      kind: "register",
    });
    const invoice = charges.invoices.get(order?.invoiceId ?? "");
    expect(invoice?.status).toBe("succeeded");
    // The invoice is net of VAT; the fake Stripe Tax adds 24 %.
    expect(invoice?.request).toMatchObject({
      amountCents: 1386,
      description: `${domain} — registration, 1 year`,
    });
    expect(invoice?.taxCents).toBe(333);
    const billingRows = await oneOffInvoicesOf(member.workspace.id);
    expect(billingRows).toEqual([
      expect.objectContaining({
        stripeInvoiceId: order?.invoiceId,
        status: "paid",
        amountCents: 1386,
        taxCents: 333,
        totalCents: 1719,
      }),
    ]);

    const registration = await registrationOf(domain);
    expect(registration).toMatchObject({
      registrar: "porkbun",
      autoRenew: true,
      status: "active",
    });
    const fake = porkbun.registrations.get(domain);
    expect(fake?.nameservers.length).toBeGreaterThan(0);
    expect(
      fake?.nameservers.every((name) => /\.ns\.hetzner\.(com|de)$/.test(name)),
    ).toBe(true);
    expect(fake?.registrarAutoRenew).toBe(false);
    expect(fake?.contact.name).toBe("Mari Maasikas");
    const zone = await need(modules).dnsService.findWorkspaceZone(
      t.get().db,
      member.workspace.id,
      domain,
    );
    expect(zone?.id).toBe(registration.zoneResourceId);
  });

  it("creates the .ee zone before it asks INWX to register", async () => {
    const member = await buyer();
    const domain = `${label()}.ee`;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    const executed = await execute(member, planned.id);
    if (!executed.ok) throw new Error(executed.message);
    expect(zoneAtRegister.at(-1)).toBe(true);
    expect((await registrationOf(domain)).registrar).toBe("inwx");
    expect(inwx.registrations.get(domain)?.contact.registryCode).toBe(
      "38001010000",
    );
  });

  it("refunds the card and marks the order failed_refunded when the registrar refuses", async () => {
    const member = await buyer();
    const domain = `${label()}.dev`;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    porkbun.failNext("register", "insufficient_funds");
    const refundsBefore = charges.creditNotes.length;
    const executed = await execute(member, planned.id);
    expect(executed.ok).toBe(false);
    expect(executed.ok ? "" : executed.message).toMatch(/card was refunded/);
    const [order] = await ordersOf(member.workspace.id);
    expect(order?.status).toBe("failed_refunded");
    // A credit note refunds the whole invoice, VAT included.
    const net = order?.amountCents ?? 0;
    expect(charges.creditNotes.slice(refundsBefore)).toEqual([
      {
        invoiceId: order?.invoiceId,
        refundedCents: net + Math.round(net * 0.24),
      },
    ]);
    expect(order?.creditNoteId).toBe(`cn_${order?.invoiceId}`);
    expect((await oneOffInvoicesOf(member.workspace.id))[0]?.status).toBe(
      "refunded",
    );
    expect(
      emails.some((email) => email.subject.includes("balance too low")),
    ).toBe(true);
    const { db, AuditEvent, drizzle } = t.get();
    const types = (
      await db
        .select({ type: AuditEvent.type })
        .from(AuditEvent)
        .where(drizzle.eq(AuditEvent.workspaceId, member.workspace.id))
    ).map((event) => event.type);
    expect(types).toEqual(
      expect.arrayContaining([
        "domain.charged",
        "domain.refunded",
        "domain.registration_failed",
        "operation.failed",
      ]),
    );
  });

  it("charges once and registers once when execute runs twice", async () => {
    const member = await buyer();
    const domain = `${label()}.net`;
    const { createDomainOperations } =
      await import("~/features/domains/server/operations");
    const purchase = createDomainOperations(need(deps)).purchase;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    const { db, operations } = t.get();
    const stored = await operations.getStoredPlan(db, {
      planId: planned.id,
      workspaceId: member.workspace.id,
    });
    const ctx = {
      db,
      workspace: member.workspace,
      actor: member.actor,
      planId: planned.id,
      draft: stored?.draft,
      trackActions: () => Promise.resolve(),
    };
    const input = { domain, autoRenew: true };
    const first = await purchase.execute(ctx, input);
    const second = await purchase.execute(ctx, input);
    expect(second).toEqual(first);
    expect((await ordersOf(member.workspace.id)).length).toBe(1);
    const charged = [...charges.invoices.values()].filter(
      (invoice) => invoice.request.metadata.domain === domain,
    );
    expect(charged).toHaveLength(1);
    expect(
      porkbun.calls.filter(
        (call) => call.method === "register" && call.domain === domain,
      ),
    ).toHaveLength(1);
  });

  it("pays the invoice on session with 3-D Secure, then registers on execute", async () => {
    const member = await buyer();
    const domain = `${label()}.org`;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    const { payment } = need(modules);
    const pay = () =>
      payment.payPlanDomains(
        t.get().db,
        {
          workspaceId: member.workspace.id,
          planId: planned.id,
          actor: { type: "user", id: member.user.id, label: null },
        },
        need(deps),
      );
    charges.setRequireAuthentication(true);
    let invoiceId = "";
    try {
      const first = await pay();
      const [quoted] = await ordersOf(member.workspace.id);
      expect(quoted?.status).toBe("quoted");
      invoiceId = quoted?.invoiceId ?? "";
      // Stripe.js handleNextAction gets the invoice's PaymentIntent secret.
      expect(first).toEqual({
        status: "requires_action",
        clientSecret: `${invoiceId}_secret`,
      });
      charges.completeAuthentication(invoiceId);
      expect(await pay()).toEqual({ status: "ready" });
      expect((await ordersOf(member.workspace.id))[0]).toMatchObject({
        status: "charged",
        invoiceId,
      });
    } finally {
      charges.setRequireAuthentication(false);
    }
    const executed = await execute(member, planned.id);
    if (!executed.ok) throw new Error(executed.message);
    const [order] = await ordersOf(member.workspace.id);
    expect(order).toMatchObject({ status: "active", invoiceId });
    expect(
      [...charges.invoices.values()].filter(
        (invoice) => invoice.request.metadata.domain === domain,
      ),
    ).toHaveLength(1);
  });

  it("refunds a browser payment whose plan never ran, and voids an invoice left at 3-D Secure", async () => {
    const { db, operations } = t.get();
    const { payment, abandoned } = need(modules);
    const member = await buyer();
    const paidDomain = `${label()}.com`;
    const waitingDomain = `${label()}.net`;
    const paidPlan = (
      await plan(member, "domain.purchase", { domain: paidDomain })
    ).plan;
    const waitingPlan = (
      await plan(member, "domain.purchase", { domain: waitingDomain })
    ).plan;
    const pay = (planId: string) =>
      payment.payPlanDomains(
        db,
        {
          workspaceId: member.workspace.id,
          planId,
          actor: { type: "user", id: member.user.id, label: null },
        },
        need(deps),
      );
    expect(await pay(paidPlan.id)).toEqual({ status: "ready" });
    charges.setRequireAuthentication(true);
    try {
      expect((await pay(waitingPlan.id)).status).toBe("requires_action");
    } finally {
      charges.setRequireAuthentication(false);
    }
    for (const planId of [paidPlan.id, waitingPlan.id]) {
      await operations.rejectPlan(db, {
        planId,
        workspace: member.workspace,
        user: member.user,
      });
    }
    const ours = (settled: { domain: string }[]) =>
      settled.filter((entry) =>
        [paidDomain, waitingDomain].includes(entry.domain),
      );
    // Order rows carry real timestamps, so the clock follows the wall clock here.
    const saved = clock.now;
    try {
      clock.now = new Date();
      // Within the grace hour nothing happens.
      expect(
        ours(await abandoned.settleAbandonedOrders(db, need(deps))),
      ).toEqual([]);
      clock.now = new Date(Date.now() + 2 * 60 * 60 * 1000);
      expect(
        ours(await abandoned.settleAbandonedOrders(db, need(deps))),
      ).toHaveLength(2);
    } finally {
      clock.now = saved;
    }
    const orders = await ordersOf(member.workspace.id);
    const paid = orders.find((order) => order.domain === paidDomain);
    const waiting = orders.find((order) => order.domain === waitingDomain);
    expect(paid?.status).toBe("failed_refunded");
    expect(charges.creditNotes.map((note) => note.invoiceId)).toContain(
      paid?.invoiceId,
    );
    expect(waiting?.status).toBe("canceled");
    expect(charges.invoices.get(waiting?.invoiceId ?? "")?.status).toBe("void");
  });

  it("fails without charging when the bank wants 3-D Secure and nobody is there", async () => {
    const member = await buyer();
    const domain = `${label()}.co`;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    charges.setRequireAuthentication(true);
    try {
      const executed = await execute(member, planned.id);
      expect(executed.ok ? "" : executed.message).toMatch(
        /Nothing was charged/,
      );
    } finally {
      charges.setRequireAuthentication(false);
    }
    const [order] = await ordersOf(member.workspace.id);
    expect(order?.status).toBe("payment_failed");
    // The invoice that waited for 3-D Secure is void, so nothing can charge it later.
    expect(charges.invoices.get(order?.invoiceId ?? "")?.status).toBe("void");
    expect(porkbun.registrations.has(domain)).toBe(false);
  });

  it("keeps purchases under the yearly domain spend cap", async () => {
    const member = await buyer();
    const { service } = need(modules);
    await service.setDomainSpendCap(
      t.get().db,
      {
        workspace: member.workspace,
        yearlyCapCents: 1000,
        actor: { type: "operator", id: "op", label: "ops@dokkr.test" },
      },
      need(deps),
    );
    await expect(
      plan(member, "domain.purchase", { domain: `${label()}.com` }),
    ).rejects.toThrow(/yearly domain limit/);
  });

  it("buys the domain in the same approval as the project's server", async () => {
    const member = await buyer();
    const { db, cloud, provider } = t.get();
    const key = await provider.createSshKey({
      name: `key-${member.user.id}`,
      publicKey: `ssh-ed25519 AAAA${member.user.id}`,
    });
    await cloud.recordResource(db, {
      workspaceId: member.workspace.id,
      projectId: t.state.projectId,
      kind: "ssh_key",
      data: key,
      name: "laptop",
    });
    const domain = `${label()}.com`;
    const { plan: planned, decision } = await plan(member, "project.setup", {
      name: "pilot-shop",
      domain,
      buyDomain: true,
    });
    expect(decision.outcome).toBe("confirm");
    expect(planned.steps?.map((step) => step.operation)).toEqual([
      "domain.purchase",
      "server.create",
      "dns_record.set",
      "dns_record.set",
    ]);
    expect(planned.cost.oneOffCents).toBe(1386);
    expect(planned.cost.monthlyCents).toBeGreaterThan(0);
    const executed = await execute(member, planned.id);
    if (!executed.ok) throw new Error(executed.message);
    expect((await ordersOf(member.workspace.id))[0]?.status).toBe("active");
    expect((await registrationOf(domain)).status).toBe("active");
  });

  it("renews 30 days before expiry: charge first, then the registrar", async () => {
    const member = await buyer();
    const domain = `${label()}.com`;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    const executed = await execute(member, planned.id);
    if (!executed.ok) throw new Error(executed.message);
    const before = await registrationOf(domain);
    const { renewals } = need(modules);
    const saved = clock.now;
    try {
      clock.now = new Date(before.expiresAt.getTime() - 20 * DAY_MS);
      const outcomes = await renewals.runDueRenewals(t.get().db, need(deps));
      expect(
        outcomes.find((entry) => entry.domain === domain)?.outcome.ok,
      ).toBe(true);
      const after = await registrationOf(domain);
      expect(after.expiresAt.getTime()).toBe(
        before.expiresAt.getTime() + 365 * DAY_MS,
      );
      const renewal = (await ordersOf(member.workspace.id)).find(
        (order) => order.kind === "renew",
      );
      expect(renewal).toMatchObject({ status: "active", amountCents: 1386 });
      // The same day again does nothing.
      const again = await renewals.runDueRenewals(t.get().db, need(deps));
      expect(again.find((entry) => entry.domain === domain)).toBeUndefined();
    } finally {
      clock.now = saved;
    }
  });

  it("emails the owner and tries again the next day when the renewal charge fails", async () => {
    const member = await buyer();
    const domain = `${label()}.com`;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    const executed = await execute(member, planned.id);
    if (!executed.ok) throw new Error(executed.message);
    const before = await registrationOf(domain);
    const { renewals } = need(modules);
    const saved = clock.now;
    try {
      clock.now = new Date(before.expiresAt.getTime() - 25 * DAY_MS);
      charges.declineNext();
      const emailsBefore = emails.length;
      const first = await renewals.runDueRenewals(t.get().db, need(deps));
      expect(
        first.find((entry) => entry.domain === domain)?.outcome,
      ).toMatchObject({
        ok: false,
        stage: "charge",
      });
      expect(
        emails.slice(emailsBefore).map((email) => email.subject),
      ).toContain(`Action needed: ${domain} was not renewed`);
      expect(
        porkbun.calls.filter(
          (call) => call.method === "renew" && call.domain === domain,
        ),
      ).toHaveLength(0);
      const failed = await registrationOf(domain);
      expect(failed.renewalAttempts).toBe(1);
      // Within the day: not tried again.
      clock.now = new Date(clock.now.getTime() + 2 * 60 * 60 * 1000);
      expect(
        (await renewals.runDueRenewals(t.get().db, need(deps))).find(
          (entry) => entry.domain === domain,
        ),
      ).toBeUndefined();
      // The next day the charge goes through and the registrar renews.
      clock.now = new Date(clock.now.getTime() + DAY_MS);
      const retried = await renewals.runDueRenewals(t.get().db, need(deps));
      expect(retried.find((entry) => entry.domain === domain)?.outcome.ok).toBe(
        true,
      );
      expect((await registrationOf(domain)).renewalAttempts).toBe(0);
      const renewalInvoices = [...charges.invoices.values()].filter(
        (invoice) =>
          invoice.request.metadata.domain === domain &&
          invoice.request.description.includes("renewal"),
      );
      expect(renewalInvoices.map((invoice) => invoice.status)).toEqual([
        "void",
        "succeeded",
      ]);
    } finally {
      clock.now = saved;
    }
  });

  it("sends expiry reminders at 30, 7 and 1 days, once each", async () => {
    const member = await buyer();
    const domain = `${label()}.com`;
    const { plan: planned } = await plan(member, "domain.purchase", {
      domain,
      autoRenew: false,
    });
    const executed = await execute(member, planned.id);
    if (!executed.ok) throw new Error(executed.message);
    const { expiresAt } = await registrationOf(domain);
    const { renewals } = need(modules);
    const saved = clock.now;
    const reminded = async (daysLeft: number) => {
      clock.now = new Date(expiresAt.getTime() - daysLeft * DAY_MS + 60_000);
      const sent = await renewals.sendExpiryReminders(t.get().db, need(deps));
      return sent
        .filter((entry) => entry.domain === domain)
        .map((entry) => entry.days);
    };
    try {
      expect(await reminded(40)).toEqual([]);
      expect(await reminded(30)).toEqual([30]);
      expect(await reminded(29)).toEqual([]);
      expect(await reminded(7)).toEqual([7]);
      expect(await reminded(1)).toEqual([1]);
      expect(await reminded(1)).toEqual([]);
    } finally {
      clock.now = saved;
    }
    expect(
      emails.some((email) => email.subject === `${domain} expires in 1 day`),
    ).toBe(true);
  });

  it("alerts operators once when a registrar balance drops below the threshold", async () => {
    const { balance, schema } = need(modules);
    const { db, drizzle } = t.get();
    porkbun.setBalance(5_000);
    const before = emails.length;
    const first = await balance.checkRegistrarBalances(db, need(deps));
    expect(first.find((entry) => entry.registrar === "porkbun")).toMatchObject({
      low: true,
      eurCents: 4650,
    });
    await balance.checkRegistrarBalances(db, need(deps));
    const alerts = emails
      .slice(before)
      .filter((email) => email.subject.includes("porkbun balance is low"));
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.to).toBe("ops@dokkr.test");
    porkbun.setBalance(100_000);
    await balance.checkRegistrarBalances(db, need(deps));
    const [row] = await db
      .select()
      .from(schema.RegistrarBalance)
      .where(drizzle.eq(schema.RegistrarBalance.registrar, "porkbun"));
    expect(row?.lowSince).toBeNull();
    expect(row?.alertedAt).toBeNull();
  });

  it("handles signed Porkbun webhooks once and refuses bad signatures", async () => {
    const member = await buyer();
    const domain = `${label()}.com`;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    const executed = await execute(member, planned.id);
    if (!executed.ok) throw new Error(executed.message);
    const { webhook, signature } = need(modules);
    const rawBody = JSON.stringify({
      event: "domain.renewed",
      id: `evt-${label()}`,
      data: { domain, tld: "com", expireDate: "2030-01-01 00:00:00" },
    });
    const timestamp = String(Math.floor(clock.now.getTime() / 1000));
    const signed = signature.signPorkbunPayload({
      rawBody,
      timestamp,
      secret: "whsec_test",
    });
    const bad = await webhook.handlePorkbunWebhook(
      t.get().db,
      { rawBody, signature: "sha256=00", timestamp },
      need(deps),
    );
    expect(bad.status).toBe(401);
    const good = await webhook.handlePorkbunWebhook(
      t.get().db,
      { rawBody, signature: signed, timestamp },
      need(deps),
    );
    expect(good).toEqual({ status: 200, body: { ok: true } });
    expect((await registrationOf(domain)).expiresAt.toISOString()).toBe(
      "2030-01-01T00:00:00.000Z",
    );
    const duplicate = await webhook.handlePorkbunWebhook(
      t.get().db,
      { rawBody, signature: signed, timestamp },
      need(deps),
    );
    expect(duplicate.body.message).toBe("Duplicate.");
  });

  const AUTH_CODE = "Xy7#kP2q-secret-epp";

  async function startTransfer(member: Member, domain: string) {
    const { plan: planned } = await plan(member, "domain.transfer_in", {
      domain,
    });
    need(modules).stash.stashAuthCode(planned.id, AUTH_CODE);
    const executed = await execute(member, planned.id);
    return { planned, executed };
  }

  it("plans a transfer with its price, the extra year, the unlock and approval notes and VAT", async () => {
    const member = await buyer();
    const domain = `taken${label()}.com`;
    const { plan: planned } = await plan(member, "domain.transfer_in", {
      domain,
    });
    // The fake's transfer price is the .com renewal: $11.08 → €13.86.
    expect(planned.cost.oneOffCents).toBe(1386);
    expect(planned.effects).toEqual(
      expect.arrayContaining([
        `Transfer ${domain} to Soroi Deploy in Mari Maasikas's name, €13.86 now. The transfer adds 1 year to its expiry date`,
        expect.stringContaining("Unlock the domain"),
        expect.stringContaining("may email you to approve the transfer"),
        "Prices exclude VAT. VAT is added at checkout based on your billing address.",
      ]),
    );
    expect(JSON.stringify(planned)).not.toContain("authCode");
    await expect(
      plan(member, "domain.transfer_in", { domain: `${label()}.com` }),
    ).rejects.toThrow(/not registered yet/);
  });

  it("charges, starts the transfer, then polls it to active with Hetzner's nameservers", async () => {
    const member = await buyer();
    const domain = `taken${label()}.com`;
    const { executed } = await startTransfer(member, domain);
    if (!executed.ok) throw new Error(executed.message);
    expect(executed.result).toMatchObject({
      name: domain,
      status: "transfer_pending",
    });
    let [order] = await ordersOf(member.workspace.id);
    expect(order).toMatchObject({
      kind: "transfer",
      status: "transfer_pending",
      amountCents: 1386,
    });
    const invoice = charges.invoices.get(order?.invoiceId ?? "");
    expect(invoice?.status).toBe("succeeded");
    expect(invoice?.request.description).toBe(
      `${domain} — transfer to Soroi Deploy, incl. 1 more year`,
    );
    expect(porkbun.transfers.get(domain)?.authCode).toBe(AUTH_CODE);
    // The zone exists from the start, so records can be added before the move.
    const zone = await need(modules).dnsService.findWorkspaceZone(
      t.get().db,
      member.workspace.id,
      domain,
    );
    expect(zone).not.toBeNull();

    const { transfer } = need(modules);
    const first = await transfer.pollTransfers(t.get().db, need(deps));
    expect(first.find((entry) => entry.domain === domain)?.state).toBe(
      "pending",
    );
    [order] = await ordersOf(member.workspace.id);
    expect(order?.status).toBe("transfer_pending");
    expect(order?.transferCheckedAt).not.toBeNull();

    porkbun.completeTransfer(domain);
    const emailsBefore = emails.length;
    const second = await transfer.pollTransfers(t.get().db, need(deps));
    expect(second.find((entry) => entry.domain === domain)?.state).toBe(
      "completed",
    );
    [order] = await ordersOf(member.workspace.id);
    expect(order?.status).toBe("active");
    const registration = await registrationOf(domain);
    expect(registration).toMatchObject({
      registrar: "porkbun",
      zoneResourceId: zone?.id,
      autoRenew: true,
    });
    expect(registration.nameserversSetAt).not.toBeNull();
    const fake = porkbun.registrations.get(domain);
    expect(
      fake?.nameservers.every((name) => /\.ns\.hetzner\.(com|de)$/.test(name)),
    ).toBe(true);
    expect(fake?.registrarAutoRenew).toBe(false);
    expect(emails.slice(emailsBefore).map((email) => email.subject)).toContain(
      `${domain} is now in Soroi Deploy`,
    );
  });

  it("alerts operators once when a transfer stays pending too long", async () => {
    const member = await buyer();
    const domain = `takenslow${label()}.com`;
    const { executed } = await startTransfer(member, domain);
    if (!executed.ok) throw new Error(executed.message);
    const { transfer } = need(modules);
    const stuckSubject = `Soroi Deploy: the transfer of ${domain} is stuck`;
    const stuckAlerts = () =>
      emails.filter((email) => email.subject === stuckSubject);
    // Order rows carry real timestamps, so the clock follows the wall clock here.
    const saved = clock.now;
    try {
      clock.now = new Date(Date.now() + 9 * DAY_MS);
      await transfer.pollTransfers(t.get().db, need(deps));
      expect(stuckAlerts()).toHaveLength(0);

      clock.now = new Date(Date.now() + 11 * DAY_MS);
      await transfer.pollTransfers(t.get().db, need(deps));
      await transfer.pollTransfers(t.get().db, need(deps));
      expect(stuckAlerts()).toEqual([
        expect.objectContaining({ to: "ops@dokkr.test" }),
      ]);
    } finally {
      clock.now = saved;
    }
    const [order] = await ordersOf(member.workspace.id);
    expect(order?.status).toBe("transfer_pending");
    expect(order?.transferStuckAlertedAt).not.toBeNull();
  });

  it("refunds with a credit note when the old registrar refuses the transfer", async () => {
    const member = await buyer();
    const domain = `taken${label()}.com`;
    const { executed } = await startTransfer(member, domain);
    if (!executed.ok) throw new Error(executed.message);
    porkbun.failTransfer(domain);
    const notesBefore = charges.creditNotes.length;
    await need(modules).transfer.pollTransfers(t.get().db, need(deps));
    const [order] = await ordersOf(member.workspace.id);
    expect(order?.status).toBe("transfer_failed_refunded");
    expect(charges.creditNotes.slice(notesBefore)).toEqual([
      { invoiceId: order?.invoiceId, refundedCents: 1386 + 333 },
    ]);
    expect(
      await need(modules).service.findRegistrationByName(t.get().db, domain),
    ).toBeNull();
    expect(
      emails.some(
        (email) =>
          email.subject === `The transfer of ${domain} did not go through`,
      ),
    ).toBe(true);
  });

  it("refunds at once when the registrar refuses to start the transfer", async () => {
    const member = await buyer();
    const domain = `taken${label()}.com`;
    porkbun.failNext("transferIn", "rejected");
    const { executed } = await startTransfer(member, domain);
    expect(executed.ok ? "" : executed.message).toMatch(
      /unlocked .* auth code is right\. Your card was refunded/,
    );
    expect(executed.ok ? "" : executed.message).not.toContain(AUTH_CODE);
    const [order] = await ordersOf(member.workspace.id);
    expect(order?.status).toBe("failed_refunded");
    expect(order?.creditNoteId).toBeTruthy();
  });

  it("refuses to run a transfer without the auth code and charges nothing", async () => {
    const member = await buyer();
    const domain = `taken${label()}.com`;
    const { plan: planned } = await plan(member, "domain.transfer_in", {
      domain,
    });
    const executed = await execute(member, planned.id);
    expect(executed.ok ? "" : executed.message).toMatch(/auth code/);
    expect(await ordersOf(member.workspace.id)).toEqual([]);
    expect(porkbun.transfers.has(domain)).toBe(false);
  });

  it("finishes a transfer from Porkbun's signed transfer webhook", async () => {
    const member = await buyer();
    const domain = `taken${label()}.com`;
    const { executed } = await startTransfer(member, domain);
    if (!executed.ok) throw new Error(executed.message);
    porkbun.completeTransfer(domain);
    const { webhook, signature } = need(modules);
    const rawBody = JSON.stringify({
      event: "domain.transfer.completed",
      id: `evt-${label()}`,
      data: { domain },
    });
    const timestamp = String(Math.floor(clock.now.getTime() / 1000));
    const answer = await webhook.handlePorkbunWebhook(
      t.get().db,
      {
        rawBody,
        signature: signature.signPorkbunPayload({
          rawBody,
          timestamp,
          secret: "whsec_test",
        }),
        timestamp,
      },
      need(deps),
    );
    expect(answer).toEqual({ status: 200, body: { ok: true } });
    expect((await ordersOf(member.workspace.id))[0]?.status).toBe("active");
    expect((await registrationOf(domain)).nameserversSetAt).not.toBeNull();
  });

  it("never stores the transfer auth code", async () => {
    const member = await buyer();
    const domain = `taken${label()}.com`;
    const { executed } = await startTransfer(member, domain);
    if (!executed.ok) throw new Error(executed.message);
    porkbun.completeTransfer(domain);
    await need(modules).transfer.pollTransfers(t.get().db, need(deps));
    expect(await t.storedText(member.workspace.id)).not.toContain(AUTH_CODE);
    expect(JSON.stringify(await ordersOf(member.workspace.id))).not.toContain(
      AUTH_CODE,
    );
    // The stash gave the code up on execute.
    const { stash } = need(modules);
    expect(stash.takeAuthCode(executed.plan.id)).toBeNull();
  });

  it("keeps owner details, registrar costs and auth codes out of plans and audit events", async () => {
    const member = await buyer({
      contact: { phone: "+372.5559876", email: "secret-owner@example.ee" },
    });
    const domain = `${label()}.com`;
    const { plan: planned } = await plan(member, "domain.purchase", { domain });
    const executed = await execute(member, planned.id);
    if (!executed.ok) throw new Error(executed.message);
    const text = await t.storedText(member.workspace.id);
    expect(text).not.toContain("secret-owner@example.ee");
    expect(text).not.toContain("5559876");
    expect(text).not.toContain("38001010000");
    expect(text).not.toContain("registrarCost");
    expect(text).not.toContain("fake-auth");
  });
});
