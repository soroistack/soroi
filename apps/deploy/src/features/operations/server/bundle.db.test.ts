import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { Guards } from "~/features/operations/server/guards";
import type { OperationsDeps } from "~/features/operations/server/service";
import type { Db } from "~/platform/db";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod/v4";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { AuditEvent } from "~/features/audit/server/schema";
import { stepRef } from "~/features/operations/bundle";
import {
  bundleStep,
  defineBundleOperation,
} from "~/features/operations/server/bundle";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { readPlanProgress } from "~/features/operations/server/plan-watch";
import { createRegistry } from "~/features/operations/server/registry";
import {
  OperationAction,
  OperationPlanStep,
} from "~/features/operations/server/schema";
import {
  approvePlan,
  executePlan,
  planOperation,
  runOperation,
} from "~/features/operations/server/service";
import { HetznerProject } from "~/features/project-pool/server/schema";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;
const subject = { type: "server", id: null, label: "web" } as const;
const executions: string[] = [];
let projectId = "";
let nextActionId = Date.now();

// A paid "machine". Its result has an address that later steps refer to.
const makeOp = defineOperation({
  name: "test.make",
  description: "Test operation.",
  input: z.object({ name: z.string(), cents: z.number().int() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: `Make ${input.name}`,
      effects: [`Make machine ${input.name}`],
      destructive: false,
      paid: true,
      cost: {
        lines: [{ label: `Machine ${input.name}`, monthlyCents: input.cents }],
        monthlyCents: input.cents,
      },
      quota: { servers: 1, primaryIpv4: 1, serverType: "cx23" },
      subject: { type: "server", id: null, label: input.name },
    }),
  execute: async ({ trackActions }, input) => {
    executions.push(`make:${input.name}`);
    nextActionId += 1;
    await trackActions(projectId, [
      { id: nextActionId, command: "create_server" },
    ]);
    return { id: `id-${input.name}`, ip: "203.0.113.9", secretToken: "s3cr3t" };
  },
});

// A free step that needs an IPv4 address, so it only validates once the reference is resolved.
const pointOp = defineOperation({
  name: "test.point",
  description: "Test operation.",
  input: z.object({ target: z.ipv4(), cents: z.number().int().default(0) }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: `Point to ${input.target}`,
      effects: [`Point to ${input.target}`],
      destructive: false,
      paid: input.cents > 0,
      cost:
        input.cents > 0
          ? {
              lines: [{ label: "Pointer", monthlyCents: input.cents }],
              monthlyCents: input.cents,
            }
          : FREE,
      subject,
    }),
  execute: (_ctx, input) => {
    executions.push(`point:${input.target}`);
    return Promise.resolve({ pointed: input.target });
  },
});

const failOp = defineOperation({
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
  execute: () => Promise.reject(new Error("hcloud-SECRET internal detail")),
});

const bundleOp = defineBundleOperation({
  name: "test.bundle",
  description: "Test bundle.",
  input: z.object({
    failAt: z.enum(["none", "middle"]).default("none"),
    // What the pointer costs once its target is known. The plan saw it as free.
    pointerCents: z.number().int().default(0),
  }),
  build: (_ctx, input) =>
    Promise.resolve({
      summary: "Set up web",
      subject,
      steps: [
        bundleStep<{ name: string; cents: number }>({
          key: "web",
          title: "Server",
          operation: "test.make",
          input: { name: "web", cents: 500 },
        }),
        ...(input.failAt === "middle"
          ? [
              bundleStep({
                key: "boom",
                title: "Boom",
                operation: "test.fail",
                input: {},
              }),
            ]
          : []),
        bundleStep<{ target: string; cents?: number }>({
          key: "dns",
          title: "Domain",
          operation: "test.point",
          input: { target: stepRef("web", "ip"), cents: input.pointerCents },
          placeholder: { effects: ["Point the domain to the new server's IP"] },
        }),
        bundleStep<{ name: string; cents: number }>({
          key: "db",
          title: "Database",
          operation: "test.make",
          input: { name: "db", cents: 700 },
        }),
      ],
    }),
});

const passingGuards: Guards = {
  checkQuota: () => Promise.resolve({ ok: true }),
  checkSpendCap: () => Promise.resolve({ ok: true }),
};

const deps: OperationsDeps = {
  registry: createRegistry([makeOp, pointOp, failOp, bundleOp]),
  guards: passingGuards,
};

describe.skipIf(!databaseUrl)("plan bundles (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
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
    await db.delete(HetznerProject).where(eq(HetznerProject.id, projectId));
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
    return { userId: id, workspace };
  }

  async function stepsOf(planId: string) {
    return db
      .select()
      .from(OperationPlanStep)
      .where(eq(OperationPlanStep.planId, planId))
      .orderBy(asc(OperationPlanStep.position));
  }

  async function auditFor(planId: string) {
    const events = await db.select().from(AuditEvent);
    return events.filter((event) => event.details?.planId === planId);
  }

  it("plans all steps as one plan with summed cost and quota", async () => {
    const { userId, workspace } = await createMember();
    const actor: Actor = {
      type: "mcp",
      userId,
      tokenId: randomUUID(),
      scope: "write",
      spendCapCents: 0,
    };
    const planned = await planOperation(
      db,
      { workspace, actor, operation: "test.bundle", input: {} },
      deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    const { plan } = planned;

    expect(planned.decision.outcome).toBe("await_approval");
    expect(plan.paid).toBe(true);
    expect(plan.destructive).toBe(false);
    expect(plan.cost.monthlyCents).toBe(1200);
    expect(plan.cost.lines).toEqual([
      { label: "Server: Machine web", monthlyCents: 500 },
      { label: "Database: Machine db", monthlyCents: 700 },
    ]);
    expect(plan.steps?.map((step) => [step.key, step.waitsFor])).toEqual([
      ["web", []],
      ["dns", ["web"]],
      ["db", []],
    ]);
    expect(plan.steps?.[1]?.effects).toEqual([
      "Point the domain to the new server's IP",
    ]);
    expect(plan.effects[0]).toBe("Step 1: Make web");
    expect(plan.effects.at(-1)).toMatch(/Nothing is undone automatically/);

    const pendingRows = await db
      .select()
      .from(OperationPlanStep)
      .where(eq(OperationPlanStep.planId, plan.id));
    expect(pendingRows).toEqual([]);
  });

  it("runs every step after one approval and resolves references", async () => {
    const { userId, workspace } = await createMember();
    const actor: Actor = {
      type: "mcp",
      userId,
      tokenId: randomUUID(),
      scope: "write",
      spendCapCents: 0,
    };
    const planned = await planOperation(
      db,
      { workspace, actor, operation: "test.bundle", input: {} },
      deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    const planId = planned.plan.id;

    const approved = await approvePlan(db, {
      planId,
      workspace,
      user: { id: userId },
    });
    expect(approved.ok).toBe(true);
    executions.length = 0;
    const executed = await executePlan(
      db,
      { planId, workspace, actor: { type: "user", userId } },
      deps,
    );
    if (!executed.ok) throw new Error(executed.message);

    expect(executions).toEqual(["make:web", "point:203.0.113.9", "make:db"]);
    expect(executed.plan.status).toBe("executed");
    expect(executed.result).toMatchObject({
      steps: [
        { key: "web", result: { id: "id-web", ip: "203.0.113.9" } },
        { key: "dns", result: { pointed: "203.0.113.9" } },
        { key: "db", result: { id: "id-db" } },
      ],
    });
    expect(JSON.stringify(executed.result)).not.toContain("s3cr3t");

    const steps = await stepsOf(planId);
    expect(steps.map((step) => step.status)).toEqual(["done", "done", "done"]);
    expect(steps[1]?.input).toEqual({ target: "203.0.113.9", cents: 0 });

    const actions = await db
      .select()
      .from(OperationAction)
      .where(eq(OperationAction.planId, planId))
      .orderBy(asc(OperationAction.stepPosition));
    expect(actions.map((action) => action.stepPosition)).toEqual([0, 2]);

    const progress = await readPlanProgress(db, {
      planId,
      workspaceId: workspace.id,
    });
    expect(progress?.steps.map((step) => step.status)).toEqual([
      "done",
      "done",
      "done",
    ]);

    const events = await auditFor(planId);
    const bundleEvents = events.filter((event) => !event.details?.bundle);
    const stepEvents = events.filter((event) => event.details?.bundle);
    expect(bundleEvents.map((event) => event.type).sort()).toEqual([
      "operation.approved",
      "operation.executed",
      "operation.planned",
    ]);
    expect(
      stepEvents.map((event) => [event.type, event.details?.step]),
    ).toEqual([
      ["operation.executed", 1],
      ["operation.executed", 2],
      ["operation.executed", 3],
    ]);
    await db.delete(OperationAction).where(eq(OperationAction.planId, planId));
  });

  it("stops at a failed step, skips the rest and undoes nothing", async () => {
    const { userId, workspace } = await createMember();
    const actor: Actor = { type: "user", userId };
    executions.length = 0;
    const planned = await planOperation(
      db,
      {
        workspace,
        actor,
        operation: "test.bundle",
        input: { failAt: "middle" },
      },
      deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.decision.outcome).toBe("confirm");
    const planId = planned.plan.id;
    await approvePlan(db, { planId, workspace, user: { id: userId } });
    const executed = await executePlan(db, { planId, workspace, actor }, deps);

    expect(executed).toMatchObject({ ok: false, reason: "failed" });
    if (executed.ok) throw new Error("Expected a failure.");
    expect(executed.message).toBe(
      "Step 2 of 4 (Boom) failed: The operation failed. Soroi Deploy logged the error. Step 1 finished and stays in place. Soroi Deploy does not undo it.",
    );
    expect(executed.message).not.toContain("SECRET");
    expect(executions).toEqual(["make:web"]);

    const steps = await stepsOf(planId);
    expect(steps.map((step) => step.status)).toEqual([
      "done",
      "failed",
      "skipped",
      "skipped",
    ]);
    expect(steps[0]?.result).toMatchObject({ id: "id-web" });

    const progress = await readPlanProgress(db, {
      planId,
      workspaceId: workspace.id,
    });
    expect(progress?.status).toBe("failed");
    expect(progress?.error).toBe(executed.message);

    const events = await auditFor(planId);
    expect(
      events
        .filter((event) => event.details?.bundle)
        .map((event) => [event.type, event.details?.step]),
    ).toEqual([
      ["operation.executed", 1],
      ["operation.failed", 2],
    ]);
    expect(events.some((event) => event.type === "operation.failed")).toBe(
      true,
    );
    await db.delete(OperationAction).where(eq(OperationAction.planId, planId));
  });

  it("refuses a step that costs more once its references resolve", async () => {
    const { userId, workspace } = await createMember();
    const actor: Actor = { type: "user", userId };
    executions.length = 0;
    const planned = await planOperation(
      db,
      {
        workspace,
        actor,
        operation: "test.bundle",
        input: { pointerCents: 300 },
      },
      deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.plan.cost.monthlyCents).toBe(1200);
    const planId = planned.plan.id;
    await approvePlan(db, { planId, workspace, user: { id: userId } });
    const executed = await executePlan(db, { planId, workspace, actor }, deps);

    if (executed.ok) throw new Error("Expected a failure.");
    expect(executed.message).toMatch(
      /^Step 2 of 3 \(Domain\) failed: It would now cost more than you approved/,
    );
    expect(executions).toEqual(["make:web"]);
    await db.delete(OperationAction).where(eq(OperationAction.planId, planId));
  });

  it("auto-runs a whole bundle for an MCP token within its spend cap", async () => {
    const { userId, workspace } = await createMember();
    const actor: Actor = {
      type: "mcp",
      userId,
      tokenId: randomUUID(),
      scope: "write",
      spendCapCents: 1500,
    };
    const outcome = await runOperation(
      db,
      { workspace, actor, operation: "test.bundle", input: {} },
      deps,
    );
    if (!outcome.ok || !("execution" in outcome)) {
      throw new Error("Expected an executed bundle.");
    }
    expect(outcome.execution).toMatchObject({
      ok: true,
      plan: { status: "executed" },
    });
    // The second bundle would pass the cap, so it waits for a person.
    const second = await planOperation(
      db,
      { workspace, actor, operation: "test.bundle", input: {} },
      deps,
    );
    expect(second).toMatchObject({
      ok: true,
      decision: { outcome: "await_approval" },
    });
    await db
      .delete(OperationAction)
      .where(eq(OperationAction.planId, outcome.plan.id));
  });
});
