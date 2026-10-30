import { randomUUID } from "node:crypto";
import type { TRPCContext } from "~/platform/trpc";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod/v4";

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
    const { workspaceRename } =
      await import("~/features/operations/server/workspace-rename");
    const workspaces = await import("~/features/workspaces/server/service");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const { user } = await import("~/features/accounts/server/auth-schema");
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
      registry: createRegistry([workspaceRename, wipe]),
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
        operation: z.literal("workspace.rename"),
        input: z.object({ name: z.string() }),
      }),
    ]);
    const router = trpc.createTRPCRouter({
      wipes: trpc.createTRPCRouter(
        createPlanProcedures(planInput, ["test.wipe"], deps),
      ),
      renames: trpc.createTRPCRouter(
        createPlanProcedures(planInput, ["workspace.rename"], deps),
      ),
    });
    const createCaller = trpc.createCallerFactory(router);
    return { db, pool, createCaller, workspaces, Workspace, user, drizzle };
  }

  async function createUser() {
    const id = randomUUID();
    const account = { id, name: "Planner", email: `${id}@example.test` };
    await modules.db.insert(modules.user).values(account);
    userIds.push(id);
    const workspace = await modules.workspaces.createPersonalWorkspace(
      modules.db,
      account,
    );
    workspaceIds.push(workspace.id);
    const session = {
      user: { ...account, emailVerified: true },
      session: { userId: id },
    } as unknown as TRPCContext["session"];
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
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    modules = await loadModules();
  });

  afterAll(async () => {
    const { db, user, Workspace, drizzle, pool } = modules;
    if (workspaceIds.length > 0)
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    if (userIds.length > 0)
      await db.delete(user).where(drizzle.inArray(user.id, userIds));
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("runs free, safe plans at once", async () => {
    const { caller } = await createUser();
    const response = await caller.renames.plan({
      operation: "workspace.rename",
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
    const { caller } = await createUser();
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
