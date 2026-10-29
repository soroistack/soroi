import { randomUUID } from "node:crypto";
import type { PlanProgress } from "~/features/operations/server/plan-watch";
import type { Db } from "~/platform/db";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyActionUpdates,
  recordActions,
} from "~/features/operations/server/action-tracker";
import { FREE } from "~/features/operations/server/define-operation";
import { hashInput } from "~/features/operations/server/input-hash";
import {
  isPlanSettled,
  watchPlanProgress,
} from "~/features/operations/server/plan-watch";
import { OperationPlan } from "~/features/operations/server/schema";
import { HetznerProject } from "~/features/project-pool/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";
import { schema } from "~/platform/schema";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("watchPlanProgress (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const workspaceIds: string[] = [];
  let projectId = "";

  beforeAll(async () => {
    const [project] = await db
      .insert(HetznerProject)
      .values({
        name: `${prefix}-project`,
        encryptedToken: "v1:x:y:z",
        acceptsWorkspaces: false,
      })
      .returning();
    if (!project) throw new Error("No project row.");
    projectId = project.id;
  });

  afterAll(async () => {
    if (workspaceIds.length > 0) {
      await db
        .delete(OperationPlan)
        .where(inArray(OperationPlan.workspaceId, workspaceIds));
      await db.delete(Workspace).where(inArray(Workspace.id, workspaceIds));
    }
    await db.delete(HetznerProject).where(eq(HetznerProject.id, projectId));
    await pool.end();
  });

  async function createPlan(status: "executing" | "executed") {
    const [workspace] = await db
      .insert(Workspace)
      .values({ name: `${prefix} workspace` })
      .returning();
    if (!workspace) throw new Error("No workspace row.");
    workspaceIds.push(workspace.id);
    const input = { name: "web-1" };
    const [plan] = await db
      .insert(OperationPlan)
      .values({
        workspaceId: workspace.id,
        operation: "test.create_server",
        input,
        inputHash: hashInput(input),
        plan: {
          summary: "Create server web-1",
          effects: ["Create server web-1"],
          destructive: false,
          paid: false,
          cost: FREE,
          subject: { type: "server", id: null, label: "web-1" },
          checks: { quota: { ok: true }, spendCap: { ok: true } },
        },
        actor: { type: "system" },
        status,
      })
      .returning();
    if (!plan) throw new Error("No plan row.");
    return { planId: plan.id, workspaceId: workspace.id };
  }

  function update(
    hetznerActionId: number,
    status: "running" | "success" | "error",
    progress: number,
  ) {
    return applyActionUpdates(db, projectId, [
      {
        hetznerActionId,
        status,
        progress,
        error:
          status === "error"
            ? { code: "server_error", message: "Disk failed" }
            : null,
        startedAt: null,
        finishedAt: status === "running" ? null : new Date(),
      },
    ]);
  }

  it("emits each change until the plan and its actions finish", async () => {
    const clock = createManualClock();
    const args = await createPlan("executing");
    const actionId = Math.floor(Math.random() * 1e9);
    const iterator = watchPlanProgress(db, { ...args, clock });

    const first = await iterator.next();
    expect(first.value).toMatchObject({ status: "executing", actions: [] });

    await db
      .update(OperationPlan)
      .set({ status: "executed" })
      .where(eq(OperationPlan.id, args.planId));
    await recordActions(db, {
      planId: args.planId,
      hetznerProjectId: projectId,
      actions: [{ id: actionId, command: "create_server" }],
    });
    const second = await clock.runUntil(iterator.next(), { stepMs: 1000 });
    expect(second.value).toMatchObject({
      status: "executed",
      actions: [{ command: "create_server", status: "running", progress: 0 }],
    });

    // Nothing changed, so the stream stays quiet until the poller writes progress.
    const pending = iterator.next();
    await clock.advance(3000);
    await update(actionId, "running", 40);
    const third = await clock.runUntil(pending, { stepMs: 1000 });
    expect(third.value).toMatchObject({
      actions: [{ status: "running", progress: 40 }],
    });

    await update(actionId, "success", 100);
    const fourth = await clock.runUntil(iterator.next(), { stepMs: 1000 });
    const settled = fourth.value as PlanProgress;
    expect(settled.actions).toMatchObject([
      { status: "success", progress: 100 },
    ]);
    expect(isPlanSettled(settled)).toBe(true);
    expect(await iterator.next()).toEqual({ done: true, value: undefined });
  });

  it("reports action errors and stops", async () => {
    const clock = createManualClock();
    const args = await createPlan("executed");
    const actionId = Math.floor(Math.random() * 1e9);
    await recordActions(db, {
      planId: args.planId,
      hetznerProjectId: projectId,
      actions: [{ id: actionId, command: "attach_volume" }],
    });
    await update(actionId, "error", 30);
    const events: PlanProgress[] = [];
    for await (const progress of watchPlanProgress(db, { ...args, clock })) {
      events.push(progress);
    }
    expect(events).toHaveLength(1);
    expect(events[0]?.actions[0]).toMatchObject({
      status: "error",
      error: { message: "Disk failed" },
    });
  });

  it("ends at once for another workspace's plan", async () => {
    const args = await createPlan("executed");
    const events: PlanProgress[] = [];
    for await (const progress of watchPlanProgress(db, {
      planId: args.planId,
      workspaceId: randomUUID(),
    })) {
      events.push(progress);
    }
    expect(events).toEqual([]);
  });

  it("stops when the client goes away", async () => {
    const clock = createManualClock();
    const args = await createPlan("executing");
    const controller = new AbortController();
    const iterator = watchPlanProgress(db, {
      ...args,
      clock,
      signal: controller.signal,
    });
    await iterator.next();
    const next = iterator.next();
    controller.abort();
    expect(await next).toEqual({ done: true, value: undefined });
  });
});
