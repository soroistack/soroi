import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { Guards } from "~/features/operations/server/guards";
import type { OperationsDeps } from "~/features/operations/server/service";
import type { Db } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod/v4";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { AuditEvent } from "~/features/audit/server/schema";
import { pollPendingActions } from "~/features/operations/server/action-tracker";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { createRegistry } from "~/features/operations/server/registry";
import {
  OperationAction,
  OperationPlan,
} from "~/features/operations/server/schema";
import {
  approvePlan,
  decidePlans,
  executePlan,
  getPlan,
  listPendingPlans,
  listReviewedPlans,
  planOperation,
  rejectPlan,
  runOperation,
} from "~/features/operations/server/service";
import { testRenameWorkspace } from "~/features/operations/server/test-operations";
import { HetznerProject } from "~/features/project-pool/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;

const executions = new Map<string, number>();
const countExecution = (planId: string) =>
  executions.set(planId, (executions.get(planId) ?? 0) + 1);

const subject = { type: "workspace", id: null, label: "test" } as const;

const slowOp = defineOperation({
  name: "test.slow",
  description: "Test operation.",
  input: z.object({ label: z.string() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: `Slow ${input.label}`,
      effects: [`Slow ${input.label}`],
      destructive: false,
      paid: false,
      cost: FREE,
      subject,
    }),
  execute: async ({ planId }) => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    countExecution(planId);
    return { done: true };
  },
});

const deleteOp = defineOperation({
  name: "test.delete",
  description: "Test operation.",
  input: z.object({ server: z.string() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: `Delete server ${input.server}`,
      effects: [`Delete server ${input.server} (CX23, fsn1) and its 2 IPs`],
      destructive: true,
      paid: false,
      cost: FREE,
      subject,
    }),
  execute: ({ planId }) => {
    countExecution(planId);
    return Promise.resolve({ deleted: true });
  },
});

const buyOp = defineOperation({
  name: "test.buy",
  description: "Test operation.",
  input: z.object({ cents: z.number().int() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: "Create server",
      effects: ["Create server web-1 (CX23, fsn1)"],
      destructive: false,
      paid: true,
      cost: {
        lines: [{ label: "Server CX23", monthlyCents: input.cents }],
        monthlyCents: input.cents,
      },
      subject,
    }),
  execute: async ({ planId, trackActions }, _input) => {
    countExecution(planId);
    await trackActions(projectId, [
      { id: Date.now(), command: "create_server" },
    ]);
    return { serverId: 42 };
  },
});

const secretOp = defineOperation({
  name: "test.secret",
  description: "Test operation.",
  input: z.object({ name: z.string() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: `Create database ${input.name}`,
      effects: [`Create database ${input.name}`],
      destructive: false,
      paid: false,
      cost: FREE,
      subject,
    }),
  execute: () =>
    Promise.resolve({
      id: "db-1",
      password: "SUPER-SECRET-PW",
      connection: { apiKey: "SUPER-SECRET-KEY", host: "db.example" },
    }),
});

const failingOp = defineOperation({
  name: "test.fail",
  description: "Test operation.",
  input: z.object({}),
  plan: () =>
    Promise.resolve({
      summary: "Fail",
      effects: ["Fail"],
      destructive: false,
      paid: false,
      cost: FREE,
      subject,
    }),
  execute: () => Promise.reject(new Error("token hcloud-SECRET leaked?")),
});

// Billing's real guards have their own tests. These tests check the engine alone.
const passingGuards: Guards = {
  checkQuota: () => Promise.resolve({ ok: true }),
  checkSpendCap: () => Promise.resolve({ ok: true }),
};

const deps: OperationsDeps = {
  registry: createRegistry([
    testRenameWorkspace,
    slowOp,
    deleteOp,
    buyOp,
    secretOp,
    failingOp,
  ]),
  guards: passingGuards,
};

const blockedGuards: Guards = {
  checkQuota: () =>
    Promise.resolve({ ok: false, reason: "Server quota reached." }),
  checkSpendCap: () => Promise.resolve({ ok: true }),
};

let projectId = "";

describe.skipIf(!databaseUrl)("operations engine (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 8 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });

  beforeAll(async () => {
    const [project] = await db
      .insert(HetznerProject)
      .values({
        name: `test-${randomUUID()}`,
        encryptedToken: "v1:x:y:z",
        acceptsWorkspaces: false,
      })
      .returning();
    if (!project) throw new Error("No project row.");
    projectId = project.id;
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createMember() {
    const id = randomUUID();
    await identityPeople.createTestPerson({
      id,
      name: "Test",
      email: `${id}@example.test`,
    });
    const workspace = await identityPeople.createTestWorkspace(db, {
      id,
      name: "Test",
    });
    return {
      user: { id },
      workspace,
      actor: { type: "user", userId: id } as Actor,
    };
  }

  async function auditFor(planId: string) {
    const events = await db.select().from(AuditEvent);
    return events.filter((event) => event.details?.planId === planId);
  }

  async function planRow(planId: string) {
    const [row] = await db
      .select()
      .from(OperationPlan)
      .where(eq(OperationPlan.id, planId));
    if (!row) throw new Error("Plan row missing.");
    return row;
  }

  async function mustPlan(args: Parameters<typeof planOperation>[1]) {
    const result = await planOperation(db, args, deps);
    if (!result.ok) throw new Error(result.message);
    return result;
  }

  it("plans, auto-approves and executes a free rename", async () => {
    const { workspace, actor } = await createMember();
    const result = await runOperation(
      db,
      {
        workspace,
        actor,
        operation: "test.rename_workspace",
        input: { name: "  Dokkr HQ " },
      },
      deps,
    );
    if (!result.ok || !("execution" in result)) {
      throw new Error("Expected an executed plan.");
    }
    expect(result.decision).toEqual({ outcome: "auto" });
    expect(result.plan.effects).toEqual([
      `Rename workspace "${workspace.name}" to "Dokkr HQ"`,
    ]);
    expect(result.execution).toMatchObject({
      ok: true,
      plan: { status: "executed" },
      result: { name: "Dokkr HQ" },
    });
    const [renamed] = await db
      .select()
      .from(Workspace)
      .where(eq(Workspace.id, workspace.id));
    expect(renamed?.name).toBe("Dokkr HQ");
    const events = await auditFor(result.plan.id);
    expect(events.map((event) => event.type).sort()).toEqual([
      "operation.approved",
      "operation.executed",
      "operation.planned",
    ]);
    expect(events.every((event) => event.workspaceId === workspace.id)).toBe(
      true,
    );
  });

  it("refuses unknown operations and invalid input without storing a plan", async () => {
    const { workspace, actor } = await createMember();
    expect(
      await planOperation(
        db,
        { workspace, actor, operation: "nope", input: {} },
        deps,
      ),
    ).toMatchObject({ ok: false, reason: "unknown_operation" });
    expect(
      await planOperation(
        db,
        {
          workspace,
          actor,
          operation: "test.rename_workspace",
          input: { name: "" },
        },
        deps,
      ),
    ).toMatchObject({ ok: false, reason: "invalid_input" });
  });

  it("needs a person's approval for destructive plans, then executes once", async () => {
    const { workspace, actor, user: member } = await createMember();
    const planned = await mustPlan({
      workspace,
      actor,
      operation: "test.delete",
      input: { server: "web-1" },
    });
    expect(planned.decision).toEqual({ outcome: "confirm" });
    expect(planned.plan.status).toBe("pending");
    expect(planned.plan.destructive).toBe(true);
    expect(
      (await listPendingPlans(db, workspace.id)).map((plan) => plan.id),
    ).toEqual([planned.plan.id]);

    const early = await executePlan(
      db,
      { planId: planned.plan.id, workspace, actor },
      deps,
    );
    expect(early).toMatchObject({ ok: false, reason: "not_approved" });

    const approved = await approvePlan(db, {
      planId: planned.plan.id,
      workspace,
      user: member,
    });
    expect(approved).toMatchObject({ ok: true, plan: { status: "approved" } });
    expect((await planRow(planned.plan.id)).approvedBy).toBe(member.id);

    const executed = await executePlan(
      db,
      { planId: planned.plan.id, workspace, actor },
      deps,
    );
    expect(executed).toMatchObject({ ok: true, plan: { status: "executed" } });
    expect(executions.get(planned.plan.id)).toBe(1);

    const again = await executePlan(
      db,
      { planId: planned.plan.id, workspace, actor },
      deps,
    );
    expect(again).toMatchObject({ ok: false, reason: "not_approved" });
    expect(executions.get(planned.plan.id)).toBe(1);
  });

  it("lists decided plans and expired agent plans as history", async () => {
    const { workspace, actor, user: member } = await createMember();
    const stranger = await createMember();
    const agent: Actor = {
      type: "mcp",
      userId: member.id,
      tokenId: randomUUID(),
      scope: "write",
      spendCapCents: 0,
    };
    const planDelete = async (by: Actor, server: string) =>
      (
        await mustPlan({
          workspace,
          actor: by,
          operation: "test.delete",
          input: { server },
        })
      ).plan.id;
    const approved = await planDelete(agent, "approved");
    await approvePlan(db, { planId: approved, workspace, user: member });
    const rejected = await planDelete(agent, "rejected");
    await rejectPlan(db, { planId: rejected, workspace, user: member });
    const unanswered = await planDelete(agent, "unanswered");
    const closedDialog = await planDelete(actor, "closed dialog");
    for (const planId of [unanswered, closedDialog]) {
      await db
        .update(OperationPlan)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(OperationPlan.id, planId));
    }
    await planDelete(agent, "still waiting");
    await runOperation(
      db,
      {
        workspace,
        actor,
        operation: "test.rename_workspace",
        input: { name: "Automatic" },
      },
      deps,
    );

    const first = await listReviewedPlans(db, workspace.id, { limit: 2 });
    expect(first.items).toMatchObject([
      { id: unanswered, status: "expired", review: null, reviewerName: null },
      {
        id: rejected,
        review: { approved: false, userId: member.id },
        reviewerName: "Test",
      },
    ]);
    const second = await listReviewedPlans(db, workspace.id, {
      limit: 2,
      cursor: first.nextCursor,
    });
    expect(second).toMatchObject({
      items: [{ id: approved, review: { approved: true, userId: member.id } }],
      nextCursor: null,
    });
    const foreign = await listReviewedPlans(db, stranger.workspace.id, {
      limit: 20,
    });
    expect(foreign.items).toEqual([]);
  });

  it("rejects a pending plan", async () => {
    const { workspace, actor, user: member } = await createMember();
    const planned = await mustPlan({
      workspace,
      actor,
      operation: "test.delete",
      input: { server: "web-2" },
    });
    expect(
      await rejectPlan(db, {
        planId: planned.plan.id,
        workspace,
        user: member,
      }),
    ).toMatchObject({ ok: true, plan: { status: "rejected" } });
    expect(
      await approvePlan(db, {
        planId: planned.plan.id,
        workspace,
        user: member,
      }),
    ).toMatchObject({ ok: false, reason: "not_pending" });
    expect((await auditFor(planned.plan.id)).map((e) => e.type)).toContain(
      "operation.rejected",
    );
  });

  it("approves several plans with one confirmation and audits each one", async () => {
    const owner = await createMember();
    const stranger = await createMember();
    const mcp: Actor = {
      type: "mcp",
      userId: owner.user.id,
      tokenId: randomUUID(),
      scope: "write",
      spendCapCents: 0,
    };
    const planBuy = async () =>
      (
        await mustPlan({
          workspace: owner.workspace,
          actor: mcp,
          operation: "test.buy",
          input: { cents: 500 },
        })
      ).plan.id;
    const [a, b, c] = [await planBuy(), await planBuy(), await planBuy()];
    const destructive = (
      await mustPlan({
        workspace: owner.workspace,
        actor: mcp,
        operation: "test.delete",
        input: { server: "batch-1" },
      })
    ).plan.id;
    const foreign = (
      await mustPlan({
        workspace: stranger.workspace,
        actor: stranger.actor,
        operation: "test.buy",
        input: { cents: 500 },
      })
    ).plan.id;
    const statusOf = async (planId: string) => (await planRow(planId)).status;

    // A destructive plan refuses the whole batch, so nothing is approved.
    expect(
      await decidePlans(db, {
        decision: "approve",
        planIds: [a, destructive],
        workspace: owner.workspace,
        user: owner.user,
      }),
    ).toMatchObject({ ok: false, reason: "destructive" });
    expect(await statusOf(a)).toBe("pending");

    // A person outside the workspace gets nothing.
    expect(
      await decidePlans(db, {
        decision: "approve",
        planIds: [a, b],
        workspace: owner.workspace,
        user: stranger.user,
      }),
    ).toMatchObject({ ok: false, reason: "not_found" });
    expect(await statusOf(a)).toBe("pending");

    const decided = await decidePlans(db, {
      decision: "approve",
      planIds: [a, b, c, b, foreign],
      workspace: owner.workspace,
      user: owner.user,
    });
    if (!decided.ok) throw new Error(decided.message);
    expect(decided.results.map((result) => [result.planId, result.ok])).toEqual(
      [
        [a, true],
        [b, true],
        [c, true],
        [foreign, false],
      ],
    );
    expect(await statusOf(foreign)).toBe("pending");
    for (const planId of [a, b, c]) {
      const row = await planRow(planId);
      expect(row).toMatchObject({
        status: "approved",
        approvedBy: owner.user.id,
        autoApproved: false,
      });
    }
    const approvals = (
      await Promise.all([a, b, c].map((planId) => auditFor(planId)))
    )
      .flat()
      .filter((event) => event.type === "operation.approved");
    expect(approvals).toHaveLength(3);
    expect(new Set(approvals.map((event) => event.details?.batchId)).size).toBe(
      1,
    );
    expect(approvals[0]?.details).toMatchObject({ batchSize: 4 });
    expect(approvals.every((event) => event.actorId === owner.user.id)).toBe(
      true,
    );

    // The approved plans run one by one, as from the plan's own page.
    expect(
      await executePlan(
        db,
        { planId: a, workspace: owner.workspace, actor: owner.actor },
        deps,
      ),
    ).toMatchObject({ ok: true, plan: { status: "executed" } });

    // Reject takes destructive plans too.
    const rejected = await decidePlans(db, {
      decision: "reject",
      planIds: [destructive, b],
      workspace: owner.workspace,
      user: owner.user,
    });
    if (!rejected.ok) throw new Error(rejected.message);
    expect(rejected.results.every((result) => result.ok)).toBe(true);
    expect(await statusOf(destructive)).toBe("rejected");
    expect(await statusOf(b)).toBe("rejected");
    const rejections = (await auditFor(destructive)).filter(
      (event) => event.type === "operation.rejected",
    );
    expect(rejections[0]?.details).toMatchObject({ batchSize: 2 });
  });

  it("does not approve or execute an expired plan", async () => {
    const { workspace, actor, user: member } = await createMember();
    const pending = await mustPlan({
      workspace,
      actor,
      operation: "test.delete",
      input: { server: "old" },
    });
    const approved = await mustPlan({
      workspace,
      actor,
      operation: "test.slow",
      input: { label: "old" },
    });
    await db
      .update(OperationPlan)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(OperationPlan.workspaceId, workspace.id));

    expect(
      (
        await getPlan(db, {
          planId: pending.plan.id,
          workspaceId: workspace.id,
        })
      )?.status,
    ).toBe("expired");
    expect(
      await approvePlan(db, {
        planId: pending.plan.id,
        workspace,
        user: member,
      }),
    ).toMatchObject({ ok: false, reason: "expired" });
    expect(
      await executePlan(
        db,
        { planId: approved.plan.id, workspace, actor },
        deps,
      ),
    ).toMatchObject({ ok: false, reason: "expired" });
    expect((await planRow(pending.plan.id)).status).toBe("expired");
    expect((await planRow(approved.plan.id)).status).toBe("expired");
    expect(executions.get(approved.plan.id)).toBeUndefined();
  });

  it("refuses a plan whose stored input changed", async () => {
    const { workspace, actor, user: member } = await createMember();
    const beforeApproval = await mustPlan({
      workspace,
      actor,
      operation: "test.delete",
      input: { server: "web-1" },
    });
    const afterApproval = await mustPlan({
      workspace,
      actor,
      operation: "test.delete",
      input: { server: "web-1" },
    });
    await approvePlan(db, {
      planId: afterApproval.plan.id,
      workspace,
      user: member,
    });
    await db
      .update(OperationPlan)
      .set({ input: { server: "db-primary" } })
      .where(eq(OperationPlan.workspaceId, workspace.id));

    expect(
      await approvePlan(db, {
        planId: beforeApproval.plan.id,
        workspace,
        user: member,
      }),
    ).toMatchObject({ ok: false, reason: "input_mismatch" });
    expect(
      await executePlan(
        db,
        { planId: afterApproval.plan.id, workspace, actor },
        deps,
      ),
    ).toMatchObject({ ok: false, reason: "input_mismatch" });
    expect((await planRow(afterApproval.plan.id)).status).toBe("failed");
    expect(executions.get(afterApproval.plan.id)).toBeUndefined();
  });

  it("runs execute() once when many calls race", async () => {
    const { workspace, actor } = await createMember();
    const planned = await mustPlan({
      workspace,
      actor,
      operation: "test.slow",
      input: { label: "race" },
    });
    expect(planned.plan.status).toBe("approved");
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        executePlan(db, { planId: planned.plan.id, workspace, actor }, deps),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(executions.get(planned.plan.id)).toBe(1);
    expect(
      (await auditFor(planned.plan.id)).filter(
        (event) => event.type === "operation.executed",
      ),
    ).toHaveLength(1);
  });

  it("hides plans from other workspaces", async () => {
    const owner = await createMember();
    const stranger = await createMember();
    const planned = await mustPlan({
      workspace: owner.workspace,
      actor: owner.actor,
      operation: "test.delete",
      input: { server: "web-1" },
    });
    const planId = planned.plan.id;

    // The stranger acts in their own workspace.
    expect(
      await approvePlan(db, {
        planId,
        workspace: stranger.workspace,
        user: stranger.user,
      }),
    ).toMatchObject({ ok: false, reason: "not_found" });
    expect(
      await rejectPlan(db, {
        planId,
        workspace: stranger.workspace,
        user: stranger.user,
      }),
    ).toMatchObject({ ok: false, reason: "not_found" });
    expect(
      await getPlan(db, { planId, workspaceId: stranger.workspace.id }),
    ).toBeNull();

    // The stranger names the owner's workspace without being a member.
    expect(
      await approvePlan(db, {
        planId,
        workspace: owner.workspace,
        user: stranger.user,
      }),
    ).toMatchObject({ ok: false, reason: "not_found" });

    await approvePlan(db, {
      planId,
      workspace: owner.workspace,
      user: owner.user,
    });
    expect(
      await executePlan(
        db,
        { planId, workspace: stranger.workspace, actor: stranger.actor },
        deps,
      ),
    ).toMatchObject({ ok: false, reason: "not_found" });
    expect(
      await executePlan(
        db,
        { planId, workspace: owner.workspace, actor: stranger.actor },
        deps,
      ),
    ).toMatchObject({ ok: false, reason: "not_found" });
    expect(executions.get(planId)).toBeUndefined();
    expect((await planRow(planId)).status).toBe("approved");
  });

  it("rejects at plan time and fails at execute time when a guard blocks", async () => {
    const { workspace, actor } = await createMember();
    const blockedAtPlan = await planOperation(
      db,
      { workspace, actor, operation: "test.slow", input: { label: "b" } },
      { ...deps, guards: blockedGuards },
    );
    expect(blockedAtPlan).toMatchObject({
      ok: true,
      decision: { outcome: "reject", reason: "Server quota reached." },
      plan: {
        status: "rejected",
        checks: { quota: { ok: false, reason: "Server quota reached." } },
      },
    });

    const planned = await mustPlan({
      workspace,
      actor,
      operation: "test.slow",
      input: { label: "later" },
    });
    expect(
      await executePlan(
        db,
        { planId: planned.plan.id, workspace, actor },
        { ...deps, guards: blockedGuards },
      ),
    ).toMatchObject({ ok: false, reason: "blocked" });
    expect((await planRow(planned.plan.id)).status).toBe("failed");
    expect(executions.get(planned.plan.id)).toBeUndefined();
  });

  it("stores a failed execute with a safe message", async () => {
    const { workspace, actor } = await createMember();
    const result = await runOperation(
      db,
      { workspace, actor, operation: "test.fail", input: {} },
      deps,
    );
    if (!result.ok || !("execution" in result)) throw new Error("No run.");
    expect(result.execution).toMatchObject({ ok: false, reason: "failed" });
    const row = await planRow(result.plan.id);
    expect(row.status).toBe("failed");
    expect(row.error).not.toContain("SECRET");
    const events = await auditFor(result.plan.id);
    expect(events.map((event) => event.type)).toContain("operation.failed");
    expect(JSON.stringify(events)).not.toContain("SECRET");
  });

  it("keeps secrets out of audit events and stored results", async () => {
    const { workspace, actor } = await createMember();
    const result = await runOperation(
      db,
      { workspace, actor, operation: "test.secret", input: { name: "app" } },
      deps,
    );
    if (!result.ok || !("execution" in result)) throw new Error("No run.");
    expect(result.execution).toMatchObject({
      ok: true,
      result: { id: "db-1", connection: { host: "db.example" } },
    });
    expect(JSON.stringify(result.execution)).not.toContain("SUPER-SECRET");
    expect(
      JSON.stringify((await planRow(result.plan.id)).result),
    ).not.toContain("SUPER-SECRET");
    const events = await auditFor(result.plan.id);
    expect(events).toHaveLength(3);
    expect(JSON.stringify(events)).not.toContain("SUPER-SECRET");
  });

  it("rejects writes from a read-only MCP token", async () => {
    const { workspace, user: member } = await createMember();
    const readOnly: Actor = {
      type: "mcp",
      userId: member.id,
      tokenId: randomUUID(),
      scope: "read",
      spendCapCents: 100_000,
    };
    const planned = await mustPlan({
      workspace,
      actor: readOnly,
      operation: "test.slow",
      input: { label: "x" },
    });
    expect(planned.decision.outcome).toBe("reject");
    expect(planned.plan.status).toBe("rejected");
    expect(
      await executePlan(
        db,
        { planId: planned.plan.id, workspace, actor: readOnly },
        deps,
      ),
    ).toMatchObject({ ok: false, reason: "forbidden" });
    const events = await auditFor(planned.plan.id);
    expect(events.map((event) => event.type).sort()).toEqual([
      "operation.planned",
      "operation.rejected",
    ]);
    expect(events[0]?.actorType).toBe("mcp");
  });

  it("auto-approves MCP paid plans only inside the remaining spend cap", async () => {
    const { workspace, user: member } = await createMember();
    const token: Actor = {
      type: "mcp",
      userId: member.id,
      tokenId: randomUUID(),
      scope: "write",
      spendCapCents: 1500,
    };
    const plans = await Promise.all(
      [1000, 1000].map((cents) =>
        mustPlan({
          workspace,
          actor: token,
          operation: "test.buy",
          input: { cents },
        }),
      ),
    );
    expect(plans.map((plan) => plan.decision.outcome).sort()).toEqual([
      "auto",
      "await_approval",
    ]);
    const small = await mustPlan({
      workspace,
      actor: token,
      operation: "test.buy",
      input: { cents: 500 },
    });
    expect(small.decision.outcome).toBe("auto");
    const destructive = await mustPlan({
      workspace,
      actor: token,
      operation: "test.delete",
      input: { server: "web-1" },
    });
    expect(destructive.decision.outcome).toBe("await_approval");
  });

  it("tracks Hetzner actions started by execute() and polls them", async () => {
    const { workspace, actor } = await createMember();
    const result = await runOperation(
      db,
      { workspace, actor, operation: "test.buy", input: { cents: 100 } },
      { ...deps },
    );
    // A UI user confirms paid plans, so the plan waits.
    if (!result.ok) throw new Error(result.message);
    expect(result.decision.outcome).toBe("confirm");
    await approvePlan(db, {
      planId: result.plan.id,
      workspace,
      user: { id: actor.type === "user" ? actor.userId : "" },
    });
    await executePlan(db, { planId: result.plan.id, workspace, actor }, deps);

    const [action] = await db
      .select()
      .from(OperationAction)
      .where(eq(OperationAction.planId, result.plan.id));
    if (!action) throw new Error("Action not tracked.");
    expect(action).toMatchObject({
      status: "running",
      command: "create_server",
    });

    const later = new Date(Date.now() + 60_000);
    const polled: number[][] = [];
    await pollPendingActions(
      db,
      (_project, ids) => {
        polled.push(ids);
        return Promise.resolve(
          ids
            .filter((id) => id === action.hetznerActionId)
            .map((id) => ({
              hetznerActionId: id,
              status: "success" as const,
              progress: 100,
              error: null,
              startedAt: null,
              finishedAt: later,
            })),
        );
      },
      later,
    );
    expect(polled.flat()).toContain(action.hetznerActionId);
    const [done] = await db
      .select()
      .from(OperationAction)
      .where(
        and(
          eq(OperationAction.planId, result.plan.id),
          eq(OperationAction.status, "success"),
        ),
      );
    expect(done).toMatchObject({ progress: 100, nextPollAt: null });
  });
});
