import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("placement group operations (database)", () => {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const clock = createManualClock();
  const fake = createFakeHetzner({
    seed: false,
    clock,
    actionDurationMs: 3000,
  });
  const fakes = new Map<string, FakeHetzner>();
  const fakeProvider = createHetznerProvider(
    createHetznerClient({
      token: "test-token",
      baseUrl: "http://hetzner.test/v1",
      fetch: fake.fetch,
    }),
  );
  const cloudDeps = { providers: fakeProjectProviders(fakes) };
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  let modules: Awaited<ReturnType<typeof loadModules>>;
  let projectId = "";

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createPlacementGroupOperations } =
      await import("~/features/placement-groups/server/operations");
    const mcpTools =
      await import("~/features/placement-groups/server/mcp-tools");
    const cloud = await import("~/features/cloud-resources/server/service");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const { OperationPlan } =
      await import("~/features/operations/server/schema");
    const drizzle = await import("drizzle-orm");
    const ops = createPlacementGroupOperations(cloudDeps);
    return {
      db,
      pool,
      operations,
      mcpTools,
      cloud,
      CloudResource,
      HetznerProject,
      Workspace,
      workspaces,
      user,
      OperationPlan,
      drizzle,
      deps: {
        registry: createRegistry(Object.values(ops)),
        guards: {
          checkQuota: () => Promise.resolve({ ok: true as const }),
          checkSpendCap: () => Promise.resolve({ ok: true as const }),
        },
      },
    };
  }

  async function createMember() {
    const { db, user, Workspace, workspaces, drizzle } = modules;
    const id = randomUUID();
    await db
      .insert(user)
      .values({ id, name: "Group tester", email: `${id}@example.test` });
    userIds.push(id);
    const created = await workspaces.createPersonalWorkspace(db, {
      id,
      name: "Group tester",
    });
    workspaceIds.push(created.id);
    const [workspace] = await db
      .update(Workspace)
      .set({ hetznerProjectId: projectId })
      .where(drizzle.eq(Workspace.id, created.id))
      .returning();
    if (!workspace) throw new Error("No workspace row.");
    const actor: Actor = { type: "user", userId: id };
    return { workspace, actor, user: { id } };
  }

  type Member = Awaited<ReturnType<typeof createMember>>;

  // Moves fake time only while something sleeps on the clock. Database work gets real event loop turns.
  async function settle<T>(promise: Promise<T>) {
    let done = false;
    const tracked = promise.finally(() => {
      done = true;
    });
    tracked.catch(() => undefined);
    while (!done) {
      if (clock.pendingTimers() > 0) await clock.advance(1000);
      else await new Promise((resolve) => setImmediate(resolve));
    }
    return tracked;
  }

  // A running server in the fake, recorded for the member like the servers feature does.
  async function addServer(member: Member, name: string, serverType = "cx23") {
    const { db, cloud } = modules;
    const created = await fakeProvider.createServer({
      name: cloud.toHetznerName(member.workspace.id, name),
      serverType,
      image: "ubuntu-24.04",
      location: "fsn1",
      sshKeys: [],
      labels: cloud.workspaceLabels(member.workspace.id),
    });
    await settle(fakeProvider.waitForAction(created.action.id, { clock }));
    const server = await fakeProvider.getServer(created.server.id);
    if (!server) throw new Error("No server in the fake.");
    return cloud.recordResource(db, {
      workspaceId: member.workspace.id,
      projectId,
      kind: "server",
      data: server,
      name,
    });
  }

  function plan(member: Member, operation: string, input: unknown) {
    return modules.operations.runOperation(
      modules.db,
      { workspace: member.workspace, actor: member.actor, operation, input },
      modules.deps,
    );
  }

  async function confirmed(member: Member, operation: string, input: unknown) {
    const { db, operations, deps } = modules;
    const planned = await plan(member, operation, input);
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.decision).toEqual({ outcome: "confirm" });
    const approved = await operations.approvePlan(db, {
      planId: planned.plan.id,
      workspace: member.workspace,
      user: member.user,
    });
    if (!approved.ok) throw new Error(approved.message);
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
    return { plan: planned.plan, executed };
  }

  function syncMirror() {
    return modules.cloud.syncProjectMirror(
      modules.db,
      {
        projectId,
        placedWorkspaceIds: new Set(workspaceIds),
        kinds: ["placement_group"],
      },
      cloudDeps,
    );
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

  afterAll(async () => {
    const { db, drizzle, pool } = modules;
    const { CloudResource, OperationPlan, Workspace, HetznerProject, user } =
      modules;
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
      await db.delete(user).where(drizzle.inArray(user.id, userIds));
    }
    await db
      .delete(HetznerProject)
      .where(drizzle.like(HetznerProject.name, `${prefix}%`));
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("creates a group, lists its servers and refuses to delete it until it is empty", async () => {
    const { db, cloud, mcpTools, deps } = modules;
    const owner = await createMember();
    const other = await createMember();
    const server = await addServer(owner, "replica-1");

    const created = await settle(
      plan(owner, "placement_group.create", { name: "replicas" }),
    );
    if (!created.ok || !("execution" in created) || !created.execution.ok) {
      throw new Error("Expected an executed plan.", { cause: created });
    }
    expect(created.plan).toMatchObject({ paid: false, destructive: false });
    const [group] = await cloud.listResources(
      db,
      owner.workspace.id,
      "placement_group",
    );
    if (!group) throw new Error("No group row.");
    expect(group).toMatchObject({
      name: "replicas",
      hetznerName: cloud.toHetznerName(owner.workspace.id, "replicas"),
      data: { type: "spread", serverIds: [] },
    });
    await expect(
      plan(owner, "placement_group.create", { name: "replicas" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const stored = fake.state.placementGroups.find(
      (entry) => String(entry.id) === group.hetznerId,
    );
    if (!stored) throw new Error("No group in the fake.");
    stored.servers = [Number(server.hetznerId)];
    await syncMirror();

    const context = (member: Member) => ({
      db,
      workspace: member.workspace,
      actor: {
        type: "mcp" as const,
        userId: member.user.id,
        tokenId: randomUUID(),
        scope: "read" as const,
        spendCapCents: 0,
      },
      baseUrl: "http://localhost:3000",
      operations: deps,
    });
    const listed = await mcpTools.listPlacementGroupsTool.run(
      context(owner),
      {},
    );
    expect(listed.data).toMatchObject([
      {
        id: group.id,
        name: "replicas",
        serverCount: 1,
        servers: [{ id: server.id, name: "replica-1" }],
      },
    ]);
    expect(
      (await mcpTools.listPlacementGroupsTool.run(context(other), {})).data,
    ).toEqual([]);

    await expect(
      plan(owner, "placement_group.delete", { id: group.id }),
    ).rejects.toThrow("still has 1 server");
    await expect(
      plan(other, "placement_group.delete", { id: group.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Hetzner moved the server out, but the mirror has not seen it yet.
    stored.servers = [];
    await syncMirror();
    stored.servers = [Number(server.hetznerId)];
    const planned = await plan(owner, "placement_group.delete", {
      id: group.id,
    });
    if (!planned.ok) throw new Error(planned.message);
    await modules.operations.approvePlan(db, {
      planId: planned.plan.id,
      workspace: owner.workspace,
      user: owner.user,
    });
    const refused = await modules.operations.executePlan(
      db,
      {
        planId: planned.plan.id,
        workspace: owner.workspace,
        actor: owner.actor,
      },
      deps,
    );
    expect(refused).toMatchObject({ ok: false, reason: "failed" });
    expect(fake.state.placementGroups).toHaveLength(1);

    stored.servers = [];
    await syncMirror();
    await confirmed(owner, "placement_group.delete", { id: group.id });
    expect(fake.state.placementGroups).toEqual([]);
    expect(
      await cloud.getResource(
        db,
        owner.workspace.id,
        "placement_group",
        group.id,
      ),
    ).toBe(null);
  });
});
