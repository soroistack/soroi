import { randomUUID } from "node:crypto";
import type { Actor, QuotaDelta } from "~/features/operations/operations";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createPricingCache } from "~/features/billing/server/pricing-cache";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("volume operations (database)", () => {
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
  const volumeDeps = {
    providers: fakeProjectProviders(fakes),
    clock,
    pricing,
  };
  const quotas: (QuotaDelta | undefined)[] = [];
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  let modules: Awaited<ReturnType<typeof loadModules>>;
  let projectId = "";

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createVolumeOperations } =
      await import("~/features/volumes/server/operations");
    const mcpTools = await import("~/features/volumes/server/mcp-tools");
    const service = await import("~/features/volumes/server/service");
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
    const ops = createVolumeOperations(volumeDeps);
    return {
      db,
      pool,
      operations,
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
          checkQuota: (_ctx: unknown, draft: { quota?: QuotaDelta }) => {
            quotas.push(draft.quota);
            return Promise.resolve({ ok: true as const });
          },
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
      .values({ id, name: "Volume tester", email: `${id}@example.test` });
    userIds.push(id);
    const created = await workspaces.createPersonalWorkspace(db, {
      id,
      name: "Volume tester",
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

  // A running server in the fake, recorded for the member like the servers feature does.
  async function addServer(member: Member, name: string, location = "fsn1") {
    const { db, cloud } = modules;
    const created = await fakeProvider.createServer({
      name: cloud.toHetznerName(member.workspace.id, name),
      serverType: "cx23",
      image: "ubuntu-24.04",
      location,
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

  function plan(member: Member, operation: string, input: unknown) {
    return modules.operations.runOperation(
      modules.db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation,
        input,
      },
      modules.deps,
    );
  }

  // Plans, approves and executes a plan that needs confirmation, like the confirm procedure.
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
    const executed = await settle(
      operations.executePlan(
        db,
        {
          planId: planned.plan.id,
          workspace: member.workspace,
          actor: member.actor,
        },
        deps,
      ),
    );
    if (!executed.ok) throw new Error(executed.message);
    return { plan: planned.plan, executed };
  }

  // Free, non-destructive plans run at once for a person.
  async function immediate(member: Member, operation: string, input: unknown) {
    const planned = await settle(plan(member, operation, input));
    if (!planned.ok || !("execution" in planned)) {
      throw new Error("Expected an executed plan.", { cause: planned });
    }
    if (!planned.execution.ok) throw new Error(planned.execution.message);
    return planned.execution;
  }

  async function openUsage(workspaceId: string) {
    const { db, UsageInterval, drizzle } = modules;
    return db
      .select()
      .from(UsageInterval)
      .where(
        drizzle.and(
          drizzle.eq(UsageInterval.workspaceId, workspaceId),
          drizzle.isNull(UsageInterval.endedAt),
        ),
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

  it("creates an attached volume, grows it, detaches and deletes it, with usage and mirror in step", async () => {
    const { db, cloud, billing } = modules;
    const member = await createMember();
    const server = await addServer(member, "web");

    quotas.length = 0;
    const created = await confirmed(member, "volume.create", {
      name: "data",
      sizeGb: 20,
      location: "fsn1",
      format: "ext4",
      serverId: server.id,
    });
    const quote = await billing.quoteVolume(
      { sizeGb: 20, location: "fsn1" },
      pricing,
    );
    expect(created.plan).toMatchObject({
      paid: true,
      destructive: false,
      cost: { monthlyCents: quote.monthlyCents },
    });
    expect(quote.monthlyCents).toBeGreaterThan(0);
    expect(created.plan.cost.lines[0]?.label).toBe(
      "20 GB volume in Falkenstein",
    );
    expect(created.plan.effects).toContain(
      'Attach it to server "web" and mount it under /mnt',
    );
    expect(new Set(quotas.map((quota) => JSON.stringify(quota)))).toEqual(
      new Set([JSON.stringify({ volumeGb: 20 })]),
    );

    const [volume] = await cloud.listResources(
      db,
      member.workspace.id,
      "volume",
    );
    if (!volume) throw new Error("No volume row.");
    expect(volume).toMatchObject({
      name: "data",
      status: "available",
      location: "fsn1",
      data: {
        sizeGb: 20,
        assignee: { type: "server", id: Number(server.hetznerId) },
      },
    });
    expect(volume.hetznerName).toBe(
      cloud.toHetznerName(member.workspace.id, "data"),
    );
    const serverRow = await cloud.getResource(
      db,
      member.workspace.id,
      "server",
      server.id,
    );
    expect(serverRow?.data.volumeIds).toEqual([Number(volume.hetznerId)]);
    const usage = await openUsage(member.workspace.id);
    expect(usage).toMatchObject([
      {
        kind: "volume",
        quantity: 20,
        resourceRef: `${projectId}:volume:${volume.hetznerId}`,
        monthlyCents: quote.monthlyCents,
      },
    ]);

    await expect(
      plan(member, "volume.resize", { id: volume.id, sizeGb: 20 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    quotas.length = 0;
    const grown = await confirmed(member, "volume.resize", {
      id: volume.id,
      sizeGb: 30,
    });
    const bigger = await billing.quoteVolume(
      { sizeGb: 30, location: "fsn1" },
      pricing,
    );
    expect(grown.plan.cost.monthlyCents).toBe(
      bigger.monthlyCents - quote.monthlyCents,
    );
    expect(new Set(quotas.map((quota) => JSON.stringify(quota)))).toEqual(
      new Set([JSON.stringify({ volumeGb: 10 })]),
    );
    expect(
      (await cloud.getResource(db, member.workspace.id, "volume", volume.id))
        ?.data.sizeGb,
    ).toBe(30);
    expect(await openUsage(member.workspace.id)).toMatchObject([
      { quantity: 30, monthlyCents: bigger.monthlyCents },
    ]);

    await expect(
      plan(member, "volume.delete", { id: volume.id }),
    ).rejects.toThrow('attached to server "web"');

    const detached = await immediate(member, "volume.detach", {
      id: volume.id,
    });
    expect(detached.plan.effects[1]).toContain("loses access");
    expect(
      (await cloud.getResource(db, member.workspace.id, "volume", volume.id))
        ?.data.assignee,
    ).toBe(null);
    expect(
      (await cloud.getResource(db, member.workspace.id, "server", server.id))
        ?.data.volumeIds,
    ).toEqual([]);

    const removed = await confirmed(member, "volume.delete", {
      id: volume.id,
    });
    expect(removed.plan).toMatchObject({ destructive: true, paid: false });
    expect(fake.state.volumes.map((entry) => entry.id)).not.toContain(
      Number(volume.hetznerId),
    );
    expect(
      await cloud.getResource(db, member.workspace.id, "volume", volume.id),
    ).toBe(null);
    expect(await openUsage(member.workspace.id)).toEqual([]);
  });

  it("attaches a detached volume and renames it", async () => {
    const { db, cloud } = modules;
    const member = await createMember();
    const server = await addServer(member, "app");
    await confirmed(member, "volume.create", {
      name: "loose",
      sizeGb: 10,
      location: "fsn1",
      format: "none",
    });
    const [volume] = await cloud.listResources(
      db,
      member.workspace.id,
      "volume",
    );
    if (!volume) throw new Error("No volume row.");
    expect(volume.data).toMatchObject({ assignee: null, format: null });

    const attached = await immediate(member, "volume.attach", {
      id: volume.id,
      serverId: server.id,
    });
    expect(attached.plan.effects[0]).toBe(
      'Attach volume "loose" (10 GB) to server "app" in Falkenstein (fsn1)',
    );
    expect(
      (await cloud.getResource(db, member.workspace.id, "volume", volume.id))
        ?.data.assignee,
    ).toEqual({ type: "server", id: Number(server.hetznerId) });

    await expect(
      plan(member, "volume.attach", { id: volume.id, serverId: server.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await immediate(member, "volume.rename", { id: volume.id, name: "kept" });
    const renamed = await cloud.getResource(
      db,
      member.workspace.id,
      "volume",
      volume.id,
    );
    expect(renamed?.name).toBe("kept");
    expect(renamed?.hetznerName).toBe(
      cloud.toHetznerName(member.workspace.id, "kept"),
    );
  });

  it("refuses a server in another location", async () => {
    const member = await createMember();
    const far = await addServer(member, "far", "hel1");
    await expect(
      plan(member, "volume.create", {
        name: "near",
        sizeGb: 10,
        location: "fsn1",
        serverId: far.id,
      }),
    ).rejects.toThrow("own location");
  });

  it("hides other workspaces' servers and volumes, also from MCP tools", async () => {
    const { db, cloud, mcpTools, deps } = modules;
    const owner = await createMember();
    const other = await createMember();
    const server = await addServer(owner, "private");
    await confirmed(owner, "volume.create", {
      name: "secret",
      sizeGb: 10,
      location: "fsn1",
    });
    const [volume] = await cloud.listResources(
      db,
      owner.workspace.id,
      "volume",
    );
    if (!volume) throw new Error("No volume row.");

    await expect(
      plan(other, "volume.create", {
        name: "steal",
        sizeGb: 10,
        location: "fsn1",
        serverId: server.id,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    for (const [operation, input] of [
      ["volume.attach", { id: volume.id, serverId: server.id }],
      ["volume.delete", { id: volume.id }],
      ["volume.resize", { id: volume.id, sizeGb: 50 }],
    ] as const) {
      await expect(plan(other, operation, input)).rejects.toMatchObject({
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
    const mine = await mcpTools.listVolumesTool.run(context(owner), {});
    expect(mine.data).toMatchObject([{ id: volume.id, name: "secret" }]);
    expect(
      (await mcpTools.listVolumesTool.run(context(other), {})).data,
    ).toEqual([]);
    const detail = await mcpTools.getVolumeTool.run(context(owner), {
      id: volume.id,
    });
    expect(detail.data).toMatchObject({ linuxDevice: volume.data.linuxDevice });
    expect(JSON.stringify(detail.data)).toContain(
      `mount -o discard,defaults ${volume.data.linuxDevice}`,
    );
    await expect(
      mcpTools.getVolumeTool.run(context(other), { id: volume.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
