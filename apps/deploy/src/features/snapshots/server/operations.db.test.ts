import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createPricingCache } from "~/features/billing/server/pricing-cache";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("snapshot operations (database)", () => {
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
  const pricing = createPricingCache({
    fetchPricing: () => fakeProvider.getPricing(),
    now: () => clock.now(),
  });
  const snapshotDeps = { providers: fakeProjectProviders(fakes), pricing };
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  let modules: Awaited<ReturnType<typeof loadModules>>;
  let projectId = "";

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createSnapshotOperations } =
      await import("~/features/snapshots/server/operations");
    const { syncSnapshots } =
      await import("~/features/snapshots/server/snapshot-sync");
    const mcpTools = await import("~/features/snapshots/server/mcp-tools");
    const service = await import("~/features/snapshots/server/service");
    const billing = await import("~/features/billing/server/service");
    const cloud = await import("~/features/cloud-resources/server/service");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { UsageInterval } = await import("~/features/billing/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const { OperationPlan } =
      await import("~/features/operations/server/schema");
    const drizzle = await import("drizzle-orm");
    const ops = createSnapshotOperations(snapshotDeps);
    return {
      db,
      pool,
      operations,
      syncSnapshots,
      mcpTools,
      service,
      billing,
      cloud,
      CloudResource,
      UsageInterval,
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
      .values({ id, name: "Snapshot tester", email: `${id}@example.test` });
    userIds.push(id);
    const created = await workspaces.createPersonalWorkspace(db, {
      id,
      name: "Snapshot tester",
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

  // Lets every running fake action finish.
  function finishAll() {
    return clock.advance(10_000);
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

  async function usageOf(workspaceId: string) {
    const { db, UsageInterval, drizzle } = modules;
    return db
      .select()
      .from(UsageInterval)
      .where(drizzle.eq(UsageInterval.workspaceId, workspaceId));
  }

  function syncMirror() {
    return modules.cloud.syncProjectMirror(
      modules.db,
      {
        projectId,
        placedWorkspaceIds: new Set(workspaceIds),
        kinds: ["image", "server"],
      },
      snapshotDeps,
    );
  }

  function syncSnapshots() {
    return modules.syncSnapshots(
      modules.db,
      { projectIds: [projectId] },
      snapshotDeps,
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

  it("snapshots a server, bills by the finished size, restores a server and deletes the snapshot", async () => {
    const { db, cloud, billing } = modules;
    const member = await createMember();
    const server = await addServer(member, "db");
    const target = await addServer(member, "db-2");

    const created = await confirmed(member, "snapshot.create", {
      serverId: server.id,
      description: "before upgrade",
    });
    const estimate = await billing.quoteSnapshot({ sizeGb: 40 }, pricing);
    expect(created.plan).toMatchObject({
      paid: true,
      destructive: false,
      cost: { monthlyCents: estimate.monthlyCents },
    });
    expect(created.plan.effects.join(" ")).toContain("compressed size");

    const [image] = await cloud.listResources(db, member.workspace.id, "image");
    if (!image) throw new Error("No image row.");
    expect(image).toMatchObject({
      name: "before upgrade",
      status: "creating",
      data: { type: "snapshot", imageSizeGb: null, diskSizeGb: 40 },
    });
    // Unknown size: no usage yet.
    expect(await usageOf(member.workspace.id)).toEqual([]);

    await finishAll();
    await syncMirror();
    const summary = await syncSnapshots();
    expect(summary.failedProjects).toEqual([]);
    const finished = await cloud.getResource(
      db,
      member.workspace.id,
      "image",
      image.id,
    );
    expect(finished?.data.status).toBe("available");
    const sizeGb = finished?.data.imageSizeGb ?? 0;
    expect(sizeGb).toBeGreaterThan(0);
    const actual = await billing.quoteSnapshot({ sizeGb }, pricing);
    const usage = await usageOf(member.workspace.id);
    expect(usage).toMatchObject([
      {
        kind: "snapshot",
        quantity: Math.ceil(sizeGb),
        monthlyCents: actual.monthlyCents,
        resourceRef: `${projectId}:image:${image.hetznerId}`,
        endedAt: null,
      },
    ]);
    expect(usage[0]?.startedAt.toISOString()).toBe(image.data.createdAt);
    // The job is idempotent.
    await syncSnapshots();
    expect(await usageOf(member.workspace.id)).toHaveLength(1);

    const arm = await addServer(member, "arm", "cax11");
    await expect(
      plan(member, "snapshot.restore", { id: image.id, serverId: arm.id }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const restored = await confirmed(member, "snapshot.restore", {
      id: image.id,
      serverId: target.id,
    });
    expect(restored.plan).toMatchObject({ destructive: true, paid: false });
    expect(restored.plan.effects).toContain(
      'All data on server "db-2" is replaced. Changes since the snapshot are lost.',
    );
    await finishAll();
    const rebuilt = await fakeProvider.getServer(Number(target.hetznerId));
    expect(rebuilt?.image?.id).toBe(Number(image.hetznerId));

    await settle(
      plan(member, "snapshot.rename", { id: image.id, description: "golden" }),
    );
    expect(
      (await cloud.getResource(db, member.workspace.id, "image", image.id))
        ?.name,
    ).toBe("golden");

    const removed = await confirmed(member, "snapshot.delete", {
      id: image.id,
    });
    expect(removed.plan.destructive).toBe(true);
    expect(fake.state.images).toEqual([]);
    expect(
      await cloud.getResource(db, member.workspace.id, "image", image.id),
    ).toBe(null);
    const [closed] = await usageOf(member.workspace.id);
    expect(closed?.endedAt).not.toBe(null);
  });

  it("adopts backups of owned servers and turns one into a paid snapshot", async () => {
    const { db, cloud, service, billing } = modules;
    const owner = await createMember();
    const other = await createMember();
    const server = await addServer(owner, "web");
    fake.state.images.push({
      id: 77_001,
      type: "backup",
      status: "available",
      name: null,
      description: "Backup 1",
      image_size: 3.2,
      disk_size: 40,
      created: new Date(clock.now()).toISOString(),
      created_from: { id: Number(server.hetznerId), name: server.hetznerName },
      bound_to: Number(server.hetznerId),
      os_flavor: "ubuntu",
      os_version: "24.04",
      rapid_deploy: false,
      protection: { delete: false },
      deprecated: null,
      deprecation: null,
      deleted: null,
      labels: {},
      architecture: "x86",
    });
    const summary = await syncSnapshots();
    expect(summary.adoptedBackups).toBe(1);
    expect((await syncSnapshots()).adoptedBackups).toBe(0);

    const listed = await service.listSnapshots(db, owner.workspace.id, pricing);
    expect(listed.snapshots).toEqual([]);
    expect(listed.backups).toMatchObject([
      {
        description: "Backup 1",
        server: { id: server.id, name: "web" },
        monthlyCents: null,
      },
    ]);
    expect(
      (await service.listSnapshots(db, other.workspace.id, pricing)).backups,
    ).toEqual([]);
    const backupId = listed.backups[0]?.id ?? "";

    await expect(
      plan(other, "snapshot.convert_backup", { id: backupId }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const converted = await confirmed(owner, "snapshot.convert_backup", {
      id: backupId,
    });
    const price = await billing.quoteSnapshot({ sizeGb: 3.2 }, pricing);
    expect(converted.plan.cost.monthlyCents).toBe(price.monthlyCents);
    expect(converted.plan.effects[0]).toContain('of server "web"');
    const row = await cloud.getResource(
      db,
      owner.workspace.id,
      "image",
      backupId,
    );
    expect(row?.data).toMatchObject({
      type: "snapshot",
      labels: cloud.workspaceLabels(owner.workspace.id),
    });
    expect(await usageOf(owner.workspace.id)).toMatchObject([
      { kind: "snapshot", quantity: 4, endedAt: null },
    ]);
  });

  it("keeps snapshots and servers of other workspaces out of reach, also from MCP", async () => {
    const { db, cloud, mcpTools, deps } = modules;
    const owner = await createMember();
    const other = await createMember();
    const server = await addServer(owner, "private");
    const theirs = await addServer(other, "theirs");
    await expect(
      plan(other, "snapshot.create", {
        serverId: server.id,
        description: "steal",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await confirmed(owner, "snapshot.create", {
      serverId: server.id,
      description: "mine",
    });
    await finishAll();
    await syncMirror();
    const [image] = await cloud.listResources(db, owner.workspace.id, "image");
    if (!image) throw new Error("No image row.");
    for (const [member, operation, input] of [
      [other, "snapshot.delete", { id: image.id }],
      [other, "snapshot.restore", { id: image.id, serverId: theirs.id }],
      [owner, "snapshot.restore", { id: image.id, serverId: theirs.id }],
    ] as const) {
      await expect(plan(member, operation, input)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    }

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
    const mine = await mcpTools.listSnapshotsTool.run(context(owner), {});
    expect(mine.data).toMatchObject({
      snapshots: [{ id: image.id, description: "mine" }],
    });
    expect(
      (await mcpTools.listSnapshotsTool.run(context(other), {})).data,
    ).toEqual({ snapshots: [], backups: [] });
  });
});
