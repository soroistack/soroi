import { randomUUID } from "node:crypto";
import type { BillingCharge } from "@soroi/suite/billing";
import type { Actor } from "~/features/operations/operations";
import type { Db } from "~/platform/db";
import { signBillingMessage } from "@soroi/suite/billing";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod/v4";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { AuditEvent } from "~/features/audit/server/schema";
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
    monthlyReport: await import("~/features/billing/server/monthly-report"),
    unpaid: await import("~/features/billing/server/unpaid-policy"),
    workspaceBilling:
      await import("~/features/billing/server/workspace-billing"),
    operations: await import("~/features/operations/server/service"),
    defineOperation:
      await import("~/features/operations/server/define-operation"),
    guards: await import("~/features/operations/server/guards"),
    registry: await import("~/features/operations/server/registry"),
    workspaces: await import("~/features/workspaces/server/service"),
    accountUsage: await import("~/features/billing/server/account-usage"),
  };
}

type Modules = Awaited<ReturnType<typeof loadModules>>;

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
      await identityPeople.deleteTestIdentity({ userIds, workspaceIds });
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

  it("reports a finished month to Soroi Account once, and again after a failure", async () => {
    const { workspace } = await createMember();
    const withoutCard = await createMember();
    await identityPeople.setTestBillingAccount(workspace.id, {});
    for (const id of [workspace.id, withoutCard.workspace.id]) {
      await m.ledger.openUsage(db, {
        workspaceId: id,
        resourceRef: ref(),
        line: serverLine,
        at: new Date("2026-09-20T00:00:00Z"),
      });
    }
    const now = new Date("2026-10-01T08:00:00Z");
    const reported: BillingCharge[] = [];
    const report = (charge: BillingCharge) => {
      reported.push(charge);
      return Promise.resolve();
    };

    await m.monthlyReport.reportFinishedMonths(
      db,
      () => Promise.reject(new Error("Soroi Account is down")),
      now,
    );
    await m.monthlyReport.reportFinishedMonths(db, report, now);
    await m.monthlyReport.reportFinishedMonths(db, report, now);

    const [period] = await db
      .select()
      .from(BillingPeriod)
      .where(eq(BillingPeriod.workspaceId, workspace.id));
    // 11 days * 24 h * 744 = 196.4 -> 197.
    expect(period).toMatchObject({
      month: "2026-09",
      status: "reported",
      totalCents: 197,
    });
    expect(
      reported.filter((charge) => charge.workspaceId === workspace.id),
    ).toEqual([
      {
        workspaceId: workspace.id,
        key: `period:${period?.id}`,
        month: "2026-09",
        lines: [{ description: "CX23 server in Falkenstein", netCents: 197 }],
      },
    ]);
    expect(reported.map((charge) => charge.workspaceId)).not.toContain(
      withoutCard.workspace.id,
    );
  });

  it("does not report a month that cost nothing", async () => {
    const { workspace } = await createMember();
    await identityPeople.setTestBillingAccount(workspace.id, {});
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
    const reported: string[] = [];
    await m.monthlyReport.reportFinishedMonths(
      db,
      (charge) => {
        reported.push(charge.workspaceId);
        return Promise.resolve();
      },
      new Date("2026-10-02T00:00:00Z"),
    );
    expect(reported).not.toContain(workspace.id);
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
        reason:
          "Add a card first. Paid resources need a card in Soroi Account, under Billing.",
      });
    });

    it("allows a paid plan under the cap and blocks one over it", async () => {
      const { member, plan } = await setup();
      await identityPeople.setTestBillingAccount(member.workspace.id, {});
      await m.workspaceBilling.updateWorkspaceBilling(db, member.workspace.id, {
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
      await identityPeople.setTestBillingAccount(member.workspace.id, {});
      await m.workspaceBilling.updateWorkspaceBilling(db, member.workspace.id, {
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

  it("follows an unpaid invoice in Soroi Account through the stages and back", async () => {
    const { workspace } = await createMember();
    const stage = async () =>
      (await m.service.getWorkspaceBilling(db, workspace.id)).unpaidStage;
    await identityPeople.setTestBillingAccount(workspace.id, {
      cardStatus: "failed",
      pastDueSince: new Date("2026-10-01T00:00:00Z"),
    });
    await m.unpaid.applyUnpaidPolicy(db, new Date("2026-10-02T00:00:00Z"));
    expect(await stage()).toBe("past_due");

    await m.unpaid.applyUnpaidPolicy(db, new Date("2026-10-16T00:00:00Z"));
    expect(await stage()).toBe("power_off");
    expect(await m.service.workspacesDueForPowerOff(db)).toContain(
      workspace.id,
    );
    expect(await m.service.workspacesDueForDeletion(db)).not.toContain(
      workspace.id,
    );
    expect(
      await m.service.checkPlanSpendCap(
        db,
        workspace.id,
        { paid: true, cost: { monthlyCents: 1 } },
        new Date("2026-10-16T00:00:00Z"),
      ),
    ).toMatchObject({ ok: false });

    await identityPeople.setTestBillingAccount(workspace.id, {});
    await identityPeople.addTestInvoice({
      workspaceId: workspace.id,
      month: "2026-09",
      status: "paid",
      netCents: 500,
    });
    await m.unpaid.applyUnpaidPolicy(db, new Date("2026-10-17T00:00:00Z"));
    expect(await stage()).toBe("none");
    expect((await m.service.getQuotaStatus(db, workspace.id)).tier).toBe(
      "established",
    );

    const events = await db
      .select({ type: AuditEvent.type })
      .from(AuditEvent)
      .where(eq(AuditEvent.workspaceId, workspace.id));
    expect(events.map((entry) => entry.type)).toEqual([
      "billing.unpaid_stage_changed",
      "billing.unpaid_stage_changed",
      "billing.unpaid_stage_changed",
    ]);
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

  describe("usage for Soroi Account", () => {
    const secret = "test-relay-secret-0123456789-0123456789";
    const now = new Date("2026-10-11T00:00:00Z");

    async function ask(
      person: { userId: string; workspaceId: string },
      signedWith = secret,
    ) {
      const response = await m.accountUsage.handleBillingUsage(
        new Request("http://deploy.test/api/billing/usage", {
          method: "POST",
          body: signBillingMessage(signedWith, "usage", "deploy", person, now),
        }),
        { db, secret, now },
      );
      return {
        status: response.status,
        body: (await response.json()) as unknown,
      };
    }

    it("shows the costs to owners and admins of the workspace only", async () => {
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

    it("shows the costs so far and the projected month", async () => {
      const { userId, workspace } = await createMember();
      await m.ledger.openUsage(db, {
        workspaceId: workspace.id,
        resourceRef: ref(),
        line: serverLine,
        at: new Date("2026-10-10T00:00:00Z"),
      });
      expect(await ask({ userId, workspaceId: workspace.id })).toEqual({
        status: 200,
        body: { monthToDateCents: 18, projectedMonthCents: 393 },
      });
    });
  });
});
