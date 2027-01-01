import { randomUUID } from "node:crypto";
import type { TRPCContext } from "~/platform/trpc";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod/v4";
import * as identityPeople from "~/features/accounts/server/identity-test-people";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("createPlanProcedures (database)", () => {
  let modules: Awaited<ReturnType<typeof loadModules>>;
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  const executed: string[] = [];

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const trpc = await import("~/platform/trpc");
    const { createPlanProcedures } =
      await import("~/features/operations/server/plan-procedures");
    const { defineOperation, FREE } =
      await import("~/features/operations/server/define-operation");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { testRenameWorkspace } =
      await import("~/features/operations/server/test-operations");
    const workspaces = await import("~/features/workspaces/server/service");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const drizzle = await import("drizzle-orm");

    const wipe = defineOperation({
      name: "test.wipe",
      description: "Test operation.",
      input: z.object({ target: z.string() }),
      plan: (_ctx, input) =>
        Promise.resolve({
          summary: `Wipe ${input.target}`,
          effects: [`Wipe ${input.target}`],
          destructive: true,
          paid: false,
          cost: FREE,
          subject: { type: "volume", id: null, label: input.target },
        }),
      execute: ({ planId }) => {
        executed.push(planId);
        return Promise.resolve({ wiped: true });
      },
    });
    const deps = {
      registry: createRegistry([testRenameWorkspace, wipe]),
      guards: {
        checkQuota: () => Promise.resolve({ ok: true as const }),
        checkSpendCap: () => Promise.resolve({ ok: true as const }),
      },
    };
    const planInput = z.discriminatedUnion("operation", [
      z.object({
        operation: z.literal("test.wipe"),
        input: z.object({ target: z.string() }),
      }),
      z.object({
        operation: z.literal("test.rename_workspace"),
        input: z.object({ name: z.string() }),
      }),
    ]);
    const router = trpc.createTRPCRouter({
      wipes: trpc.createTRPCRouter(
        createPlanProcedures(planInput, ["test.wipe"], deps),
      ),
      renames: trpc.createTRPCRouter(
        createPlanProcedures(planInput, ["test.rename_workspace"], deps),
      ),
    });
    const createCaller = trpc.createCallerFactory(router);
    return { db, pool, createCaller, workspaces, Workspace, drizzle };
  }

  async function createUser(reauthAt: Date | null = new Date()) {
    const id = randomUUID();
    const account = { id, name: "Planner", email: `${id}@example.test` };
    await identityPeople.createTestPerson(account);
    userIds.push(id);
    const workspace = await identityPeople.createTestWorkspace(
      modules.db,
      account,
    );
    workspaceIds.push(workspace.id);
    const session: TRPCContext["session"] = {
      user: { ...account, emailVerified: true },
      session: {
        id,
        method: "password",
        workspaceId: workspace.id,
        reauthAt,
        providerEmail: null,
      },
    };
    const context: TRPCContext = {
      db: modules.db,
      headers: new Headers(),
      session,
      connectionParams: null,
    };
    return { workspace, caller: modules.createCaller(context) };
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    modules = await loadModules();
  });

  afterAll(async () => {
    const { db, Workspace, drizzle, pool } = modules;
    const { ApprovalStepUp } =
      await import("~/features/operations/server/schema");
    if (userIds.length > 0) {
      await db
        .delete(ApprovalStepUp)
        .where(drizzle.inArray(ApprovalStepUp.sessionId, userIds));
    }
    if (workspaceIds.length > 0)
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    if (userIds.length > 0)
      await identityPeople.deleteTestIdentity({ userIds: userIds });
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("runs free, safe plans at once", async () => {
    const { caller } = await createUser();
    const response = await caller.renames.plan({
      operation: "test.rename_workspace",
      input: { name: "Apollo" },
    });
    expect(response.decision).toEqual({ outcome: "auto" });
    expect(response.plan.status).toBe("executed");
    expect(response.result).toMatchObject({ name: "Apollo" });
  });

  it("holds destructive plans until the planner confirms them", async () => {
    const { caller } = await createUser();
    const response = await caller.wipes.plan({
      operation: "test.wipe",
      input: { target: "disk" },
    });
    expect(response.decision).toEqual({ outcome: "confirm" });
    expect(response.plan).toMatchObject({
      status: "pending",
      destructive: true,
      subject: { label: "disk" },
    });
    expect(executed).not.toContain(response.plan.id);

    const confirmed = await caller.wipes.confirm({
      planId: response.plan.id,
    });
    expect(confirmed.plan.status).toBe("executed");
    expect(confirmed.result).toEqual({ wiped: true });
    expect(executed).toContain(response.plan.id);
  });

  it("confirms without a recent sign-in on the All approval level", async () => {
    const { caller, workspace } = await createUser(null);
    await modules.db
      .update(modules.Workspace)
      .set({ approvalLevel: "all" })
      .where(modules.drizzle.eq(modules.Workspace.id, workspace.id));
    const planned = await caller.wipes.plan({
      operation: "test.wipe",
      input: { target: "disk" },
    });
    const confirmed = await caller.wipes.confirm({ planId: planned.plan.id });
    expect(confirmed.plan.status).toBe("executed");
  });

  it("asks for a recent sign-in before it confirms on all + 2FA", async () => {
    const hourAgo = new Date(Date.now() - 3_600_000);
    for (const reauthAt of [hourAgo, null]) {
      const { caller, workspace } = await createUser(reauthAt);
      await modules.db
        .update(modules.Workspace)
        .set({ approvalLevel: "all_2fa" })
        .where(modules.drizzle.eq(modules.Workspace.id, workspace.id));
      const planned = await caller.wipes.plan({
        operation: "test.wipe",
        input: { target: "disk" },
      });
      await expect(
        caller.wipes.confirm({ planId: planned.plan.id }),
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
      expect(executed).not.toContain(planned.plan.id);
    }
  });

  it("confirms only the feature's own plans made by the same person", async () => {
    const owner = await createUser();
    const planned = await owner.caller.wipes.plan({
      operation: "test.wipe",
      input: { target: "logs" },
    });

    // Another feature's confirm does not run this operation.
    await expect(
      owner.caller.renames.confirm({ planId: planned.plan.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const stranger = await createUser();
    await expect(
      stranger.caller.wipes.confirm({ planId: planned.plan.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(executed).not.toContain(planned.plan.id);
  });

  it("turns engine refusals into tRPC errors", async () => {
    const { caller, workspace } = await createUser();
    await modules.db
      .update(modules.Workspace)
      .set({ approvalLevel: "all" })
      .where(modules.drizzle.eq(modules.Workspace.id, workspace.id));
    const planned = await caller.wipes.plan({
      operation: "test.wipe",
      input: { target: "cache" },
    });
    await caller.wipes.confirm({ planId: planned.plan.id });
    await expect(
      caller.wipes.confirm({ planId: planned.plan.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
