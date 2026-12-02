import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("server operations (database)", () => {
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
    const service = await import("~/features/servers/server/service");
    const { powerOffUnpaidServers } =
      await import("~/features/servers/server/unpaid-power-off");
    const mcpTools = await import("~/features/servers/server/mcp-tools");
    const cloud = await import("~/features/cloud-resources/server/service");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { UsageInterval } = await import("~/features/billing/server/schema");
    const { updateWorkspaceBilling } =
      await import("~/features/billing/server/workspace-billing");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { OperationAction, OperationPlan } =
      await import("~/features/operations/server/schema");
    const drizzle = await import("drizzle-orm");
    const serverDeps = {
      providers,
      // Waiting for a Hetzner action moves fake time forward, so the fake's actions finish.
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
    const serverOps = createServerOperations(serverDeps);
    return {
      db,
      pool,
      operations,
      service,
      powerOffUnpaidServers,
      mcpTools,
      cloud,
      CloudResource,
      UsageInterval,
      updateWorkspaceBilling,
      HetznerProject,
      Workspace,
      workspaces,
      OperationAction,
      OperationPlan,
      drizzle,
      serverDeps,
      deps: {
        registry: createRegistry(Object.values(serverOps)),
        guards: {
          checkQuota: billingGuards.checkQuota,
          checkSpendCap: () => Promise.resolve({ ok: true as const }),
        },
      },
    };
  }

  async function createMember() {
    const { db, Workspace, drizzle } = modules;
    const id = randomUUID();
    await identityPeople.createTestPerson({
      id,
      name: "Server tester",
      email: `${id}@example.test`,
    });
    userIds.push(id);
    const created = await identityPeople.createTestWorkspace(db, {
      id,
      name: "Server tester",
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

  function plan(member: Member, operation: string, input: unknown) {
    return modules.operations.planOperation(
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

  // Plans, approves and executes like the confirm dialog.
  async function run(member: Member, operation: string, input: unknown) {
    const { db, operations, deps } = modules;
    const planned = await plan(member, operation, input);
    if (!planned.ok) throw new Error(planned.message);
    if (planned.plan.status === "pending") {
      const approved = await operations.approvePlan(db, {
        planId: planned.plan.id,
        workspace: member.workspace,
        user: member.user,
      });
      if (!approved.ok) throw new Error(approved.message);
    }
    const executed =
      planned.plan.status === "executed"
        ? null
        : await operations.executePlan(
            db,
            {
              planId: planned.plan.id,
              workspace: member.workspace,
              actor: member.actor,
            },
            deps,
          );
    if (executed && !executed.ok) throw new Error(executed.message);
    return { planned, executed };
  }

  async function launch(
    member: Member,
    overrides: Record<string, unknown> = {},
  ) {
    const { executed } = await run(member, "server.create", {
      name: "web-1",
      location: "fsn1",
      serverType: "cx23",
      image: "ubuntu-24.04",
      sshKeyIds: [member.sshKey.id],
      ...overrides,
    });
    const result = executed?.result as { id: string } | undefined;
    if (!result) throw new Error("No server result.");
    await clock.advance(10_000);
    return result.id;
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

  it("plans a launch with specs, prices and quota, then creates and bills the server", async () => {
    const { db, cloud, OperationAction, drizzle } = modules;
    const member = await createMember();
    const input = {
      name: "web-1",
      location: "fsn1",
      serverType: "cx23",
      image: "ubuntu-24.04",
      sshKeyIds: [member.sshKey.id],
    };
    const planned = await plan(member, "server.create", input);
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.decision).toEqual({ outcome: "confirm" });
    expect(planned.plan).toMatchObject({ paid: true, destructive: false });
    expect(planned.plan.effects[0]).toBe(
      'Launch server "web-1": CX23 (2 vCPU, 4 GB RAM, 40 GB disk) in Falkenstein (fsn1)',
    );
    expect(planned.plan.effects).toContain(
      'Add SSH key "laptop". Soroi Deploy sets no root password.',
    );
    expect(planned.plan.effects).toContain(
      "Assign a public IPv4 and IPv6 address",
    );
    expect(planned.plan.effects).toContain(
      'Create firewall "default" that allows SSH (22) and ping from anywhere',
    );
    expect(planned.plan.effects).toContain(
      'Inbound: SSH (22) and ping open via firewall "default". Change it in Firewalls.',
    );
    expect(planned.plan.cost.lines.map((line) => line.label)).toEqual([
      "CX23 server in Falkenstein",
      "Primary IPv4 in Falkenstein",
      "Primary IPv6 in Falkenstein",
    ]);
    expect(planned.plan.cost.monthlyCents).toBe(
      planned.plan.cost.lines.reduce((sum, line) => sum + line.monthlyCents, 0),
    );
    expect(planned.plan.checks.quota).toEqual({ ok: true });

    const serverId = await launch(member);
    const tag = cloud.workspaceTag(member.workspace.id);
    const hetznerServer = fake.state.servers.find(
      (server) => server.name === `${tag}-web-1`,
    );
    if (!hetznerServer) throw new Error("No server in the fake.");
    expect(hetznerServer.labels).toMatchObject({
      "dokkr.workspace": member.workspace.id,
      "dokkr.managed": "true",
    });
    const egress = fake.state.firewalls.find(
      (firewall) => firewall.name === "dokkr-system-egress",
    );
    const defaults = await cloud.listResources(
      db,
      member.workspace.id,
      "firewall",
    );
    expect(defaults.map((firewall) => firewall.name)).toEqual(["default"]);
    const defaultFirewall = defaults[0];
    expect(
      defaultFirewall?.data.rules.map((rule) => [
        rule.protocol,
        rule.port,
        rule.sourceIps,
      ]),
    ).toEqual([
      ["tcp", "22", ["0.0.0.0/0", "::/0"]],
      ["icmp", null, ["0.0.0.0/0", "::/0"]],
    ]);
    expect(hetznerServer.public_net.firewalls?.map((f) => f.id)).toEqual([
      egress?.id,
      Number(defaultFirewall?.hetznerId),
    ]);
    // The mirror row lists the server at once, without a sync.
    expect(defaultFirewall?.data.appliedTo).toEqual([
      { type: "server", serverId: hetznerServer.id },
    ]);

    const row = await cloud.getResource(
      db,
      member.workspace.id,
      "server",
      serverId,
    );
    expect(row).toMatchObject({ name: "web-1", hetznerName: `${tag}-web-1` });
    const ips = await cloud.listResources(
      db,
      member.workspace.id,
      "primary_ip",
    );
    expect(ips.map((ip) => ip.data.type).sort()).toEqual(["ipv4", "ipv6"]);

    const ipv4 = ips.find((ip) => ip.data.type === "ipv4");
    const ipv6 = ips.find((ip) => ip.data.type === "ipv6");
    const usage = await openUsage(member.workspace.id);
    expect(usage.map((line) => [line.kind, line.resourceRef]).sort()).toEqual(
      [
        ["primary_ipv4", `${projectId}:primary_ip:${ipv4?.hetznerId}`],
        ["primary_ipv6", `${projectId}:primary_ip:${ipv6?.hetznerId}`],
        ["server", `${projectId}:server:${hetznerServer.id}`],
      ].sort(),
    );

    const all = await db
      .select({ command: OperationAction.command })
      .from(OperationAction)
      .where(drizzle.eq(OperationAction.hetznerProjectId, projectId));
    expect(all.map((action) => action.command)).toContain("create_server");

    const detail = await modules.service.getServerDetail(
      db,
      member.workspace.id,
      serverId,
      modules.serverDeps,
    );
    expect(detail).toMatchObject({
      name: "web-1",
      city: "Falkenstein",
      monthlyCents: planned.plan.cost.monthlyCents,
    });
    expect(detail?.firewalls).toEqual([
      { id: null, name: "Soroi Deploy egress firewall", system: true },
      { id: defaultFirewall?.id, name: "default", system: false },
    ]);
  });

  it("refuses types that are not sold in the location", async () => {
    const member = await createMember();
    await expect(
      plan(member, "server.create", {
        name: "far",
        location: "ash",
        serverType: "cx23",
        image: "ubuntu-24.04",
        sshKeyIds: [member.sshKey.id],
      }),
    ).rejects.toThrow(/CX23 is not available in Ashburn/);
  });

  it("blocks dedicated vCPU types on a new workspace", async () => {
    const member = await createMember();
    const planned = await plan(member, "server.create", {
      name: "big",
      location: "fsn1",
      serverType: "ccx13",
      image: "ubuntu-24.04",
      sshKeyIds: [member.sshKey.id],
    });
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.decision.outcome).toBe("reject");
    expect(planned.plan.status).toBe("rejected");
    const quota = planned.plan.checks.quota;
    expect(quota.ok ? null : quota.reason).toMatch(/^Dedicated vCPU/);
  });

  it("refuses a server without SSH keys and another workspace's key", async () => {
    const member = await createMember();
    const other = await createMember();
    const base = {
      name: "keys",
      location: "fsn1",
      serverType: "cx23",
      image: "ubuntu-24.04",
    };
    const none = await plan(member, "server.create", {
      ...base,
      sshKeyIds: [],
    });
    expect(none).toMatchObject({ ok: false, reason: "invalid_input" });
    await expect(
      plan(member, "server.create", {
        ...base,
        sshKeyIds: [other.sshKey.id],
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("turns on backups after the create actions and bills them", async () => {
    const member = await createMember();
    const serverId = await launch(member, { name: "backed", backups: true });
    const row = await modules.cloud.getResource(
      modules.db,
      member.workspace.id,
      "server",
      serverId,
    );
    const server = (await fakeProvider.getServer(Number(row?.hetznerId)))
      ? fake.state.servers.find((entry) => String(entry.id) === row?.hetznerId)
      : null;
    expect(server?.backup_window).toBe("22-02");
    const usage = await openUsage(member.workspace.id);
    expect(usage.find((line) => line.kind === "server_backup")).toMatchObject({
      resourceRef: `${projectId}:server_backup:${server?.id}`,
    });
  });

  it("resizes only a stopped server and re-prices its usage", async () => {
    const { UsageInterval, db, drizzle } = modules;
    const member = await createMember();
    const serverId = await launch(member, { name: "grow" });
    await expect(
      plan(member, "server.resize", { id: serverId, serverType: "cx33" }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });

    const off = await run(member, "server.power", {
      id: serverId,
      command: "poweroff",
    });
    expect(off.planned.plan.destructive).toBe(true);
    await clock.advance(10_000);

    const before = (await openUsage(member.workspace.id)).find(
      (line) => line.kind === "server",
    );
    const resized = await run(member, "server.resize", {
      id: serverId,
      serverType: "cx33",
    });
    expect(resized.planned.plan.effects[0]).toContain(
      "from CX23 (2 vCPU, 4 GB RAM, 40 GB disk) to CX33 (4 vCPU, 8 GB RAM, 80 GB disk)",
    );
    expect(resized.planned.plan.cost.lines[0]?.label).toBe(
      "CX33 server in Falkenstein",
    );
    const after = (await openUsage(member.workspace.id)).find(
      (line) => line.kind === "server",
    );
    expect(after?.resourceRef).toBe(before?.resourceRef);
    expect(after?.label).toBe("CX33 server in Falkenstein");
    expect(after?.monthlyCents).toBeGreaterThan(before?.monthlyCents ?? 0);
    const [closed] = await db
      .select()
      .from(UsageInterval)
      .where(drizzle.eq(UsageInterval.id, before?.id ?? ""));
    expect(closed?.endedAt).not.toBeNull();
  });

  it("deletes a server, closes its billing and marks it and its IPs gone", async () => {
    const { db, cloud } = modules;
    const member = await createMember();
    const serverId = await launch(member, { name: "doomed" });
    const removed = await run(member, "server.delete", { id: serverId });
    expect(removed.planned.plan.destructive).toBe(true);
    expect(removed.planned.plan.effects[0]).toBe(
      'Delete server "doomed" (CX23, Falkenstein) and erase its disk',
    );
    expect(
      removed.planned.plan.effects.filter((effect) =>
        effect.startsWith("Release primary"),
      ),
    ).toHaveLength(2);
    expect(await openUsage(member.workspace.id)).toEqual([]);
    expect(
      await cloud.getResource(db, member.workspace.id, "server", serverId),
    ).toBeNull();
    expect(
      await cloud.listResources(db, member.workspace.id, "primary_ip"),
    ).toEqual([]);
    await clock.advance(10_000);
    const names = (await fakeProvider.listServers()).map(
      (server) => server.name,
    );
    expect(names).not.toContain(
      `${cloud.workspaceTag(member.workspace.id)}-doomed`,
    );
  });

  it("reuses the default firewall and keeps linked mirror rows fresh", async () => {
    const { db, cloud } = modules;
    const member = await createMember();
    const tag = cloud.workspaceTag(member.workspace.id);
    const network = await cloud.recordResource(db, {
      workspaceId: member.workspace.id,
      projectId,
      kind: "network",
      data: await fakeProvider.createNetwork({
        name: `${tag}-app-net`,
        ipRange: "10.0.0.0/16",
        subnets: [{ ipRange: "10.0.0.0/24", networkZone: "eu-central" }],
      }),
      name: "app-net",
    });
    const web = await cloud.recordResource(db, {
      workspaceId: member.workspace.id,
      projectId,
      kind: "firewall",
      data: await fakeProvider.createFirewall({
        name: `${tag}-web`,
        rules: [],
      }),
      name: "web",
    });

    const first = await launch(member, { name: "plain-1" });
    const planned = await plan(member, "server.create", {
      name: "plain-2",
      location: "fsn1",
      serverType: "cx23",
      image: "ubuntu-24.04",
      sshKeyIds: [member.sshKey.id],
    });
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.plan.effects).not.toContain(
      'Create firewall "default" that allows SSH (22) and ping from anywhere',
    );
    expect(planned.plan.effects).toContain(
      'Inbound: SSH (22) and ping open via firewall "default". Change it in Firewalls.',
    );
    const second = await launch(member, { name: "plain-2" });
    const firewalls = await cloud.listResources(
      db,
      member.workspace.id,
      "firewall",
    );
    const defaults = firewalls.filter(
      (firewall) => firewall.name === "default",
    );
    expect(defaults).toHaveLength(1);
    const servers = await cloud.listResources(
      db,
      member.workspace.id,
      "server",
    );
    const hetznerIdOf = (id: string) =>
      Number(servers.find((server) => server.id === id)?.hetznerId);
    expect(defaults[0]?.data.appliedTo).toEqual([
      { type: "server", serverId: hetznerIdOf(first) },
      { type: "server", serverId: hetznerIdOf(second) },
    ]);

    // New workspaces may run 3 servers.
    await run(member, "server.delete", { id: first });
    const linked = await launch(member, {
      name: "linked",
      networkId: network.id,
      firewallIds: [web.id],
    });
    const linkedRow = await cloud.getResource(
      db,
      member.workspace.id,
      "server",
      linked,
    );
    const linkedHetznerId = Number(linkedRow?.hetznerId);
    expect(linkedRow?.data.privateNetworks).toEqual([
      { networkId: Number(network.hetznerId), ip: "10.0.0.2" },
    ]);
    const freshNetwork = await cloud.getResource(
      db,
      member.workspace.id,
      "network",
      network.id,
    );
    expect(freshNetwork?.data.serverIds).toEqual([linkedHetznerId]);
    const freshWeb = await cloud.getResource(
      db,
      member.workspace.id,
      "firewall",
      web.id,
    );
    expect(freshWeb?.data.appliedTo).toEqual([
      { type: "server", serverId: linkedHetznerId },
    ]);

    await run(member, "server.delete", { id: linked });
    const afterNetwork = await cloud.getResource(
      db,
      member.workspace.id,
      "network",
      network.id,
    );
    expect(afterNetwork?.data.serverIds).toEqual([]);
    const afterWeb = await cloud.getResource(
      db,
      member.workspace.id,
      "firewall",
      web.id,
    );
    expect(afterWeb?.data.appliedTo).toEqual([]);
  });

  it("refuses more than four firewalls and a snapshot that does not fit", async () => {
    const { db, cloud } = modules;
    const member = await createMember();
    const ids = Array.from({ length: 5 }, () => randomUUID());
    const tooMany = await plan(member, "server.create", {
      name: "walled",
      location: "fsn1",
      serverType: "cx23",
      image: "ubuntu-24.04",
      sshKeyIds: [member.sshKey.id],
      firewallIds: ids,
    });
    expect(tooMany).toMatchObject({ ok: false, reason: "invalid_input" });

    const source = await launch(member, { name: "source", serverType: "cx33" });
    const sourceRow = await cloud.getResource(
      db,
      member.workspace.id,
      "server",
      source,
    );
    const created = await fakeProvider.createServerSnapshot(
      Number(sourceRow?.hetznerId),
      { description: "golden" },
    );
    await clock.runUntil(
      fakeProvider.waitForAction(created.action.id, { clock }),
    );
    const image = await fakeProvider.getImage(created.image.id);
    if (!image) throw new Error("No snapshot in the fake.");
    const snapshot = await cloud.recordResource(db, {
      workspaceId: member.workspace.id,
      projectId,
      kind: "image",
      data: image,
      name: "golden",
    });

    const small = await plan(member, "server.create", {
      name: "from-golden",
      location: "fsn1",
      serverType: "cx23",
      snapshotId: snapshot.id,
      sshKeyIds: [member.sshKey.id],
    }).catch((error: unknown) => error);
    expect(small).toBeInstanceOf(Error);
    expect(small instanceof Error ? small.message : "").toContain(
      "needs a 80 GB disk",
    );

    const fromSnapshot = await launch(member, {
      name: "from-golden",
      serverType: "cx33",
      image: undefined,
      snapshotId: snapshot.id,
    });
    const booted = await cloud.getResource(
      db,
      member.workspace.id,
      "server",
      fromSnapshot,
    );
    expect(booted?.data.image?.id).toBe(image.id);
  });

  it("powers off servers of unpaid workspaces only, once", async () => {
    const { db, OperationPlan, drizzle } = modules;
    const due = await createMember();
    const paid = await createMember();
    const dueServer = await launch(due, { name: "unpaid" });
    const paidServer = await launch(paid, { name: "paid" });
    await modules.updateWorkspaceBilling(db, due.workspace.id, {
      paymentState: "suspended",
      unpaidStage: "power_off",
      pastDueSince: new Date(Date.now() - 20 * 86_400_000),
    });
    const jobDeps = { cloud: modules.serverDeps, operations: modules.deps };

    const first = await modules.powerOffUnpaidServers(db, jobDeps);
    expect(first.poweredOff).toContain(dueServer);
    expect(first.poweredOff).not.toContain(paidServer);
    expect(first.failed).toEqual([]);
    await clock.advance(10_000);

    const second = await modules.powerOffUnpaidServers(db, jobDeps);
    expect(second.poweredOff).not.toContain(dueServer);

    const plans = await db
      .select({
        workspaceId: OperationPlan.workspaceId,
        status: OperationPlan.status,
        actor: OperationPlan.actor,
      })
      .from(OperationPlan)
      .where(
        drizzle.and(
          drizzle.eq(OperationPlan.operation, "server.power"),
          drizzle.inArray(OperationPlan.workspaceId, [
            due.workspace.id,
            paid.workspace.id,
          ]),
        ),
      );
    expect(plans).toEqual([
      {
        workspaceId: due.workspace.id,
        status: "executed",
        actor: { type: "system" },
      },
    ]);
    const live = await modules.service.refreshServer(
      db,
      due.workspace.id,
      dueServer,
      modules.serverDeps,
    );
    expect(live?.data.status).toBe("off");
  });

  it("MCP server tools only see the caller's workspace", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const owner = await createMember();
    const other = await createMember();
    const serverId = await launch(owner, { name: "mine" });
    const context = (member: Member) => ({
      db: modules.db,
      workspace: member.workspace,
      actor: {
        type: "mcp" as const,
        userId: member.user.id,
        tokenId: randomUUID(),
        scope: "read" as const,
        spendCapCents: 0,
      },
      baseUrl: "http://localhost:3000",
      operations: modules.deps,
    });
    const { listServersTool, getServerTool } = modules.mcpTools;
    const mine = await listServersTool.run(context(owner), {});
    expect(mine.data).toMatchObject([{ id: serverId, name: "mine" }]);
    const theirs = await listServersTool.run(context(other), {});
    expect(theirs.data).toEqual([]);
    await expect(
      getServerTool.run(context(other), { id: serverId }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const found = await getServerTool.run(context(owner), { id: serverId });
    expect(found.data).toMatchObject({ id: serverId, name: "mine" });
    vi.mocked(console.error).mockRestore();
  });
});
