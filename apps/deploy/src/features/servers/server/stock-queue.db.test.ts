import { randomUUID } from "node:crypto";
import type { z } from "zod/v4";
import type { Actor } from "~/features/operations/operations";
import type { createServerInput } from "~/features/servers/servers";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("server stock queue (database)", () => {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const clock = createManualClock();
  const fake: FakeHetzner = createFakeHetzner({
    seed: false,
    clock,
    actionDurationMs: 4000,
  });
  const fakes = new Map<string, FakeHetzner>();
  const providers = fakeProjectProviders(fakes);
  const fakeProvider = createHetznerProvider(
    createHetznerClient({
      token: "test-token",
      baseUrl: "http://hetzner.test/v1",
      fetch: fake.fetch,
    }),
  );
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  let modules: Awaited<ReturnType<typeof loadModules>>;
  let projectId = "";

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { billingGuards } =
      await import("~/features/operations/server/guards");
    const { createServerOperations } =
      await import("~/features/servers/server/operations");
    const { createServerCatalog } =
      await import("~/features/servers/server/catalog");
    const stock = await import("~/features/servers/server/stock-queue");
    const service = await import("~/features/servers/server/service");
    const cloud = await import("~/features/cloud-resources/server/service");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { OperationPlan } =
      await import("~/features/operations/server/schema");
    const { ServerStockWait } =
      await import("~/features/servers/server/schema");
    const drizzle = await import("drizzle-orm");
    const serverDeps = {
      providers,
      clock: {
        now: () => clock.now(),
        sleep: (ms: number) => clock.advance(ms),
      },
      catalog: createServerCatalog({ providers }),
      pricing: {
        get: () => fakeProvider.getPricing(),
        clear: () => undefined,
      },
    };
    const deps = {
      registry: createRegistry(
        Object.values(createServerOperations(serverDeps)),
      ),
      guards: {
        checkQuota: billingGuards.checkQuota,
        checkSpendCap: () => Promise.resolve({ ok: true as const }),
      },
    };
    return {
      db,
      pool,
      operations,
      stock,
      service,
      cloud,
      CloudResource,
      HetznerProject,
      Workspace,
      workspaces,
      OperationPlan,
      ServerStockWait,
      drizzle,
      serverDeps,
      deps,
      stockDeps: {
        cloud: serverDeps,
        operations: deps,
        now: () => new Date(clock.now()),
        workspaceIds,
      },
    };
  }

  async function createMember() {
    const { db, Workspace, drizzle } = modules;
    const id = randomUUID();
    await identityPeople.createTestPerson({
      id,
      name: "Stock tester",
      email: `${id}@example.test`,
    });
    userIds.push(id);
    const created = await identityPeople.createTestWorkspace(db, {
      id,
      name: "Stock tester",
    });
    workspaceIds.push(created.id);
    const [workspace] = await db
      .update(Workspace)
      .set({ hetznerProjectId: projectId })
      .where(drizzle.eq(Workspace.id, created.id))
      .returning();
    if (!workspace) throw new Error("No workspace row.");
    const actor: Actor = { type: "user", userId: id };
    const key = await fakeProvider.createSshKey({
      name: `${prefix}-${id}`,
      publicKey: `ssh-ed25519 AAAA${id}`,
    });
    const sshKey = await modules.cloud.recordResource(db, {
      workspaceId: workspace.id,
      projectId,
      kind: "ssh_key",
      data: key,
      name: "laptop",
    });
    return { workspace, actor, user: { id }, sshKey };
  }

  type Member = Awaited<ReturnType<typeof createMember>>;

  function launchInput(
    member: Member,
    overrides: Partial<z.input<typeof createServerInput>> = {},
  ): z.input<typeof createServerInput> {
    return {
      name: "hel-1",
      location: "hel1",
      serverType: "cx33",
      image: "ubuntu-24.04",
      sshKeyIds: [member.sshKey.id],
      ...overrides,
    };
  }

  function queue(
    member: Member,
    request: Parameters<typeof modules.stock.queueForStock>[1]["request"],
  ) {
    return modules.stock.queueForStock(
      modules.db,
      { workspace: member.workspace, userId: member.user.id, request },
      modules.stockDeps,
    );
  }

  async function queued(member: Member, request: Parameters<typeof queue>[1]) {
    const result = await queue(member, request);
    if (!result.ok) throw new Error(result.reason);
    return result.id;
  }

  const tick = () => modules.stock.runStockQueue(modules.db, modules.stockDeps);

  async function waitOf(member: Member, id: string) {
    const waits = await modules.stock.listStockWaits(
      modules.db,
      member.workspace.id,
      new Date(clock.now()),
    );
    const found = waits.find((entry) => entry.id === id);
    if (!found) throw new Error("No stock wait.");
    return found;
  }

  async function statusOf(id: string) {
    const [row] = await modules.db
      .select({ status: modules.ServerStockWait.status })
      .from(modules.ServerStockWait)
      .where(modules.drizzle.eq(modules.ServerStockWait.id, id));
    return row?.status;
  }

  // Launches an in-stock server like the confirm dialog does.
  async function launchNow(member: Member, input: Record<string, unknown>) {
    const { db, operations, deps } = modules;
    const planned = await operations.planOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "server.create",
        input,
      },
      deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    await operations.approvePlan(db, {
      planId: planned.plan.id,
      workspace: member.workspace,
      user: member.user,
    });
    const executed = await operations.executePlan(
      db,
      {
        planId: planned.plan.id,
        workspace: member.workspace,
        actor: member.actor,
      },
      deps,
    );
    if (!executed.ok) throw new Error(executed.message);
    await clock.advance(10_000);
    return (executed.result as { id: string }).id;
  }

  async function hetznerServerOf(member: Member, serverId: string) {
    const row = await modules.cloud.getResource(
      modules.db,
      member.workspace.id,
      "server",
      serverId,
    );
    if (!row) throw new Error("No server row.");
    const server = await fakeProvider.getServer(Number(row.hetznerId));
    return server
      ? {
          status: server.status,
          serverType: server.serverType.name,
          location: server.location,
        }
      : null;
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    vi.stubEnv("DOKKR_MARKUP_PCT", "20");
    modules = await loadModules();
    const [project] = await modules.db
      .insert(modules.HetznerProject)
      .values({
        name: `${prefix}-project`,
        encryptedToken: "v1:x:y:z",
        acceptsWorkspaces: false,
      })
      .returning();
    if (!project) throw new Error("No project row.");
    projectId = project.id;
    fakes.set(projectId, fake);
  });

  afterEach(() => {
    fake.state.serverTypeStock = {};
  });

  afterAll(async () => {
    const { db, drizzle, pool } = modules;
    const { CloudResource, OperationPlan, Workspace, HetznerProject } = modules;
    await db
      .delete(CloudResource)
      .where(drizzle.eq(CloudResource.hetznerProjectId, projectId));
    if (workspaceIds.length > 0) {
      await db
        .delete(OperationPlan)
        .where(drizzle.inArray(OperationPlan.workspaceId, workspaceIds));
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    }
    if (userIds.length > 0) {
      await identityPeople.deleteTestIdentity({ userIds: userIds });
    }
    await db
      .delete(HetznerProject)
      .where(drizzle.like(HetznerProject.name, `${prefix}%`));
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("offers an out-of-stock type as queueable in the launch options", async () => {
    const member = await createMember();
    const options = await modules.service.getCreateOptions(
      modules.db,
      member.workspace,
      modules.serverDeps,
    );
    const cx33 = options.serverTypes.find((type) => type.name === "cx33");
    expect(cx33?.availableIn).not.toContain("hel1");
    expect(cx33?.queueableIn).toEqual(["hel1"]);
    const cpx22 = options.serverTypes.find((type) => type.name === "cpx22");
    expect(cpx22?.queueableIn).toEqual(["ash", "hil"]);
  });

  it("launches a queued server as the person once the type is in stock", async () => {
    const member = await createMember();
    const id = await queued(member, {
      operation: "server.create",
      input: launchInput(member),
    });
    expect(await waitOf(member, id)).toMatchObject({
      operation: "server.create",
      label: "hel-1",
      serverType: "cx33",
      city: "Helsinki",
      status: "waiting",
    });

    await tick();
    expect((await waitOf(member, id)).status).toBe("waiting");

    fake.setServerTypeStock("cx33", "hel1", true);
    await tick();
    const done = await waitOf(member, id);
    expect(done).toMatchObject({ status: "done", error: null });
    if (!done.serverId) throw new Error("No launched server.");
    await clock.advance(10_000);
    const server = await hetznerServerOf(member, done.serverId);
    expect(server).toEqual({
      status: "running",
      serverType: "cx33",
      location: "hel1",
    });

    const plans = await modules.db
      .select()
      .from(modules.OperationPlan)
      .where(
        modules.drizzle.eq(
          modules.OperationPlan.workspaceId,
          member.workspace.id,
        ),
      );
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({
      operation: "server.create",
      status: "executed",
      approvedBy: member.user.id,
      actor: { type: "user", userId: member.user.id },
    });
  });

  it("refuses types that are in stock, unknown, not sold there or locked", async () => {
    const member = await createMember();
    const refusal = async (input: Parameters<typeof launchInput>[1]) => {
      const result = await queue(member, {
        operation: "server.create",
        input: launchInput(member, input),
      });
      return result.ok ? null : { code: result.code, reason: result.reason };
    };
    expect(await refusal({ serverType: "cx23" })).toEqual({
      code: "CONFLICT",
      reason:
        "CX23 is in stock in Helsinki now. Launch or resize it right away.",
    });
    expect(await refusal({ serverType: "cx999" })).toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await refusal({ location: "ash" })).toEqual({
      code: "PRECONDITION_FAILED",
      reason:
        "CX33 is not sold in Ashburn, VA. Pick another location or server type.",
    });
    expect(
      await refusal({ serverType: "cx22", location: "fsn1" }),
    ).toMatchObject({ code: "PRECONDITION_FAILED" });
    fake.setServerTypeStock("ccx13", "hel1", false);
    expect(await refusal({ serverType: "ccx13" })).toEqual({
      code: "PRECONDITION_FAILED",
      reason: "Dedicated vCPU servers unlock after your first paid invoice.",
    });
  });

  it("refuses a second wait with the same server name", async () => {
    const member = await createMember();
    await queued(member, {
      operation: "server.create",
      input: launchInput(member),
    });
    const second = await queue(member, {
      operation: "server.create",
      input: launchInput(member),
    });
    expect(second).toMatchObject({ ok: false, code: "CONFLICT" });
  });

  it("cancels a waiting item, and hides it from other workspaces", async () => {
    const member = await createMember();
    const other = await createMember();
    const id = await queued(member, {
      operation: "server.create",
      input: launchInput(member),
    });
    const { db, stock } = modules;
    expect(
      await stock.cancelStockWait(db, { workspaceId: other.workspace.id, id }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await stock.listStockWaits(db, other.workspace.id)).toEqual([]);

    expect(
      await stock.cancelStockWait(db, { workspaceId: member.workspace.id, id }),
    ).toEqual({ ok: true });
    expect(await statusOf(id)).toBe("cancelled");
    expect(await stock.listStockWaits(db, member.workspace.id)).toEqual([]);
    expect(
      await stock.cancelStockWait(db, { workspaceId: member.workspace.id, id }),
    ).toMatchObject({ ok: false, code: "CONFLICT" });

    fake.setServerTypeStock("cx33", "hel1", true);
    await tick();
    expect(await statusOf(id)).toBe("cancelled");
  });

  it("shows a finished wait until 10 minutes after the list first showed it", async () => {
    const member = await createMember();
    const hour = 60 * 60 * 1000;
    const finishedAt = new Date(clock.now() - 30 * 24 * hour);
    const [row] = await modules.db
      .insert(modules.ServerStockWait)
      .values({
        workspaceId: member.workspace.id,
        userId: member.user.id,
        operation: "server.create",
        input: launchInput(member),
        serverType: "cx33",
        location: "hel1",
        label: "hel-1",
        status: "failed",
        error: "Out of luck.",
        finishedAt,
      })
      .returning({ id: modules.ServerStockWait.id });
    if (!row) throw new Error("No stock wait.");
    const listAt = (offsetMs: number) =>
      modules.stock.listStockWaits(
        modules.db,
        member.workspace.id,
        new Date(clock.now() + offsetMs),
      );

    expect(await listAt(0)).toMatchObject([
      { id: row.id, status: "failed", error: "Out of luck." },
    ]);
    expect(await listAt(9 * 60 * 1000)).toHaveLength(1);
    expect(await listAt(11 * 60 * 1000)).toEqual([]);
  });

  it("shuts a running server down, resizes it and starts it when stock appears", async () => {
    const member = await createMember();
    const serverId = await launchNow(
      member,
      launchInput(member, { name: "resize-me", serverType: "cx23" }),
    );
    const id = await queued(member, {
      operation: "server.resize",
      input: { id: serverId, serverType: "cx33" },
    });
    expect(await waitOf(member, id)).toMatchObject({
      operation: "server.resize",
      label: "resize-me",
      location: "hel1",
      serverId,
    });

    await tick();
    expect((await waitOf(member, id)).status).toBe("waiting");
    expect((await hetznerServerOf(member, serverId))?.status).toBe("running");

    fake.setServerTypeStock("cx33", "hel1", true);
    await tick();
    expect((await waitOf(member, id)).status).toBe("stopping");

    await clock.advance(5000);
    await tick();
    expect((await waitOf(member, id)).status).toBe("resizing");

    await clock.advance(5000);
    await tick();
    expect((await waitOf(member, id)).status).toBe("starting");

    await clock.advance(5000);
    await tick();
    expect(await waitOf(member, id)).toMatchObject({
      status: "done",
      error: null,
    });
    expect(await hetznerServerOf(member, serverId)).toMatchObject({
      status: "running",
      serverType: "cx33",
    });
  });

  it("starts the server again when the person loses their role during the shutdown", async () => {
    const member = await createMember();
    const serverId = await launchNow(
      member,
      launchInput(member, { name: "role-race", serverType: "cx23" }),
    );
    const id = await queued(member, {
      operation: "server.resize",
      input: { id: serverId, serverType: "cx33" },
    });
    fake.setServerTypeStock("cx33", "hel1", true);
    await tick();
    expect((await waitOf(member, id)).status).toBe("stopping");

    await identityPeople.removeTestMember(member.workspace.id, member.user.id);
    await identityPeople.addTestMember(
      member.workspace.id,
      member.user.id,
      "member",
    );
    await clock.advance(5000);
    await tick();
    expect((await waitOf(member, id)).status).toBe("failed");
    await clock.advance(5000);
    expect(await hetznerServerOf(member, serverId)).toMatchObject({
      status: "running",
      serverType: "cx23",
    });
  });

  it("starts the server again and keeps waiting when stock runs out during the shutdown", async () => {
    const member = await createMember();
    const serverId = await launchNow(
      member,
      launchInput(member, { name: "stock-race", serverType: "cx23" }),
    );
    const id = await queued(member, {
      operation: "server.resize",
      input: { id: serverId, serverType: "cx33" },
    });
    fake.setServerTypeStock("cx33", "hel1", true);
    await tick();
    expect((await waitOf(member, id)).status).toBe("stopping");

    fake.setServerTypeStock("cx33", "hel1", false);
    await clock.advance(5000);
    await tick();
    expect((await waitOf(member, id)).status).toBe("waiting");
    await clock.advance(5000);
    expect(await hetznerServerOf(member, serverId)).toMatchObject({
      status: "running",
      serverType: "cx23",
    });
  });
});
