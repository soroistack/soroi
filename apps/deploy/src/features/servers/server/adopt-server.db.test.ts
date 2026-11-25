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

describe.skipIf(!databaseUrl)("server.adopt (database)", () => {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const clock = createManualClock();
  const fake = createFakeHetzner({ seed: false, clock });
  const other = createFakeHetzner({ seed: false, clock });
  const fakes = new Map<string, FakeHetzner>();
  // The own-servers project is not in the map: any cloud call for it fails the test.
  const providers = fakeProjectProviders(fakes);
  const hetznerOf = (target: FakeHetzner) =>
    createHetznerProvider(
      createHetznerClient({
        token: "test-token",
        baseUrl: "http://hetzner.test/v1",
        fetch: target.fetch,
      }),
    );
  const hetzner = hetznerOf(fake);
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  const serverIds: string[] = [];
  let projectId = "";
  let otherProjectId = "";
  let m: Awaited<ReturnType<typeof load>>;

  async function load() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createServerOperations } =
      await import("~/features/servers/server/operations");
    const servers = await import("~/features/servers/server/service");
    const cloud = await import("~/features/cloud-resources/server/service");
    const { AppServer } = await import("~/features/apps/server/schema");
    const { AgentCommand } = await import("~/features/databases/server/schema");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { UsageInterval } = await import("~/features/billing/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const { OperationAction, OperationPlan } =
      await import("~/features/operations/server/schema");
    const drizzle = await import("drizzle-orm");
    const ops = createServerOperations({
      providers,
      clock: {
        now: () => clock.now(),
        sleep: (ms: number) => clock.advance(ms),
      },
      pricing: { get: () => hetzner.getPricing(), clear: () => undefined },
    });
    return {
      db,
      pool,
      operations,
      servers,
      cloud,
      AppServer,
      AgentCommand,
      CloudResource,
      UsageInterval,
      HetznerProject,
      Workspace,
      workspaces,
      user,
      OperationAction,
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

  async function member() {
    const { db, user, Workspace, workspaces, drizzle } = m;
    const id = randomUUID();
    await db
      .insert(user)
      .values({ id, name: "Adopt tester", email: `${id}@example.test` });
    userIds.push(id);
    const created = await workspaces.createPersonalWorkspace(db, {
      id,
      name: "Adopt tester",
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

  type Member = Awaited<ReturnType<typeof member>>;
  const system: Actor = { type: "system" };

  function plan(acting: Member, operation: string, input: unknown) {
    return m.operations.planOperation(
      m.db,
      { workspace: acting.workspace, actor: system, operation, input },
      m.deps,
    );
  }

  async function run(acting: Member, operation: string, input: unknown) {
    const planned = await m.operations.planOperation(
      m.db,
      { workspace: acting.workspace, actor: acting.actor, operation, input },
      m.deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    if (planned.plan.status === "pending") {
      const approved = await m.operations.approvePlan(m.db, {
        planId: planned.plan.id,
        workspace: acting.workspace,
        user: acting.user,
      });
      if (!approved.ok) throw new Error(approved.message);
    }
    const executed = await m.operations.executePlan(
      m.db,
      {
        planId: planned.plan.id,
        workspace: acting.workspace,
        actor: acting.actor,
      },
      m.deps,
    );
    if (!executed.ok) throw new Error(executed.message);
    return executed.result as Record<string, unknown> & { id: string };
  }

  // How the ops script runs it: as the system, planned and executed at once.
  async function adopt(acting: Member, id: string) {
    const planned = await plan(acting, "server.adopt", { id });
    if (!planned.ok) throw new Error(planned.message);
    const executed = await m.operations.executePlan(
      m.db,
      { planId: planned.plan.id, workspace: acting.workspace, actor: system },
      m.deps,
    );
    if (!executed.ok) throw new Error(executed.message);
    return { plan: planned.plan, result: executed.result };
  }

  async function cloudServer(
    name: string,
    options: { serverType?: string; labels?: Record<string, string> } = {},
    target = hetzner,
  ) {
    const created = await target.createServer({
      name: `${prefix}-${name}`,
      serverType: options.serverType ?? "cx23",
      image: "ubuntu-24.04",
      location: "hel1",
      labels: options.labels,
    });
    return created.server;
  }

  // An own server with a connected agent and one queued host command.
  async function ownServer(acting: Member, name: string, ipv4: string) {
    const { id } = await run(acting, "server.add_own", { name, ipv4 });
    serverIds.push(id);
    const [appServer] = await m.db
      .update(m.AppServer)
      .set({
        agentTokenHash: `hash-${randomUUID()}`,
        bootstrapTokenHash: null,
        bootstrapExpiresAt: null,
        status: "ready",
      })
      .where(m.drizzle.eq(m.AppServer.serverResourceId, id))
      .returning();
    if (!appServer) throw new Error("No app server row.");
    const [command] = await m.db
      .insert(m.AgentCommand)
      .values({
        appServerId: appServer.id,
        type: "applyRoutes",
        payload: { routes: [] },
      })
      .returning();
    if (!command) throw new Error("No command row.");
    return { id, appServer, command };
  }

  function resourceRow(id: string) {
    return m.db
      .select()
      .from(m.CloudResource)
      .where(m.drizzle.eq(m.CloudResource.id, id))
      .then((rows) => rows[0]);
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "https://dokkr.test");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    m = await load();
    const projects = await m.db
      .insert(m.HetznerProject)
      .values([
        {
          name: `${prefix}-project`,
          encryptedToken: "v1:x:y:z",
          acceptsWorkspaces: false,
        },
        {
          name: `${prefix}-other`,
          encryptedToken: "v1:x:y:z",
          acceptsWorkspaces: false,
        },
      ])
      .returning();
    projectId = projects[0]?.id ?? "";
    otherProjectId = projects[1]?.id ?? "";
    fakes.set(projectId, fake);
    fakes.set(otherProjectId, other);
  });

  afterAll(async () => {
    const { db, drizzle, pool } = m;
    if (workspaceIds.length > 0) {
      await db
        .delete(m.UsageInterval)
        .where(drizzle.inArray(m.UsageInterval.workspaceId, workspaceIds));
      await db
        .delete(m.AppServer)
        .where(drizzle.inArray(m.AppServer.workspaceId, workspaceIds));
    }
    if (serverIds.length > 0) {
      await db
        .delete(m.CloudResource)
        .where(drizzle.inArray(m.CloudResource.id, serverIds));
    }
    await db
      .delete(m.CloudResource)
      .where(
        drizzle.inArray(m.CloudResource.hetznerProjectId, [
          projectId,
          otherProjectId,
        ]),
      );
    if (workspaceIds.length > 0) {
      const plans = await db
        .select({ id: m.OperationPlan.id })
        .from(m.OperationPlan)
        .where(drizzle.inArray(m.OperationPlan.workspaceId, workspaceIds));
      if (plans.length > 0) {
        await db.delete(m.OperationAction).where(
          drizzle.inArray(
            m.OperationAction.planId,
            plans.map((row) => row.id),
          ),
        );
      }
      await db
        .delete(m.OperationPlan)
        .where(drizzle.inArray(m.OperationPlan.workspaceId, workspaceIds));
      await db
        .delete(m.Workspace)
        .where(drizzle.inArray(m.Workspace.id, workspaceIds));
    }
    if (userIds.length > 0) {
      await db.delete(m.user).where(drizzle.inArray(m.user.id, userIds));
    }
    await db
      .delete(m.HetznerProject)
      .where(drizzle.like(m.HetznerProject.name, `${prefix}%`));
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("turns an own server into a Dokkr app server and keeps its agent and queue", async () => {
    const acting = await member();
    const target = await cloudServer("apps-1");
    const own = await ownServer(acting, "apps-1", target.ipv4 ?? "");
    const before = await resourceRow(own.id);

    const { plan: planned, result } = await adopt(acting, own.id);
    expect(planned.destructive).toBe(true);
    expect(planned.subject.label).toBe("apps-1");
    expect(planned.effects).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          `Take over cloud server "${target.name}" (CX23`,
        ),
        "Apps keep running. The Dokkr agent, its token and its queued commands stay as they are.",
        `Create firewall "default" that allows SSH (22) and ping from anywhere, and apply it`,
        `Create firewall "web" that opens HTTP (80) and HTTPS (443) to anyone, and apply it`,
      ]),
    );
    expect(planned.effects.join("\n")).not.toMatch(/hetzner/i);
    expect(result).toMatchObject({ id: own.id, name: "apps-1" });

    // Same row ID, so apps, the app server, metrics and audit history stay linked.
    const row = await resourceRow(own.id);
    expect(row).toMatchObject({
      id: own.id,
      workspaceId: acting.workspace.id,
      hetznerProjectId: projectId,
      hetznerId: String(target.id),
      name: "apps-1",
      hetznerName: m.cloud.toHetznerName(acting.workspace.id, "apps-1"),
      location: "hel1",
      goneAt: null,
    });
    expect(row?.createdAt).toEqual(before?.createdAt);

    const live = await hetzner.getServer(target.id);
    expect(live?.name).toBe(
      m.cloud.toHetznerName(acting.workspace.id, "apps-1"),
    );
    expect(live?.labels).toMatchObject(
      m.cloud.workspaceLabels(acting.workspace.id),
    );
    const firewalls = await hetzner.listFirewalls();
    const appliedNames = firewalls
      .filter((firewall) => live?.firewallIds.includes(firewall.id))
      .map((firewall) => firewall.name)
      .sort();
    expect(appliedNames).toEqual(
      [
        m.cloud.SYSTEM_EGRESS_FIREWALL_NAME,
        m.cloud.toHetznerName(acting.workspace.id, "default"),
        m.cloud.toHetznerName(acting.workspace.id, "web"),
      ].sort(),
    );

    const [appServer] = await m.db
      .select()
      .from(m.AppServer)
      .where(m.drizzle.eq(m.AppServer.serverResourceId, own.id));
    expect(appServer).toMatchObject({
      id: own.appServer.id,
      agentTokenHash: own.appServer.agentTokenHash,
      status: "ready",
      attached: false,
      bootstrapTokenHash: null,
    });
    const [command] = await m.db
      .select()
      .from(m.AgentCommand)
      .where(m.drizzle.eq(m.AgentCommand.id, own.command.id));
    expect(command).toMatchObject({
      appServerId: own.appServer.id,
      status: own.command.status,
    });

    const [listed] = await m.servers.listServers(m.db, acting.workspace.id, {
      providers,
    });
    expect(listed).toMatchObject({ id: own.id, own: false, city: "Helsinki" });
    const ips = await m.cloud.listResources(
      m.db,
      acting.workspace.id,
      "primary_ip",
    );
    expect(ips.map((ip) => ip.data.ip)).toContain(target.ipv4);
    const usage = await m.db
      .select({ resourceRef: m.UsageInterval.resourceRef })
      .from(m.UsageInterval)
      .where(m.drizzle.eq(m.UsageInterval.workspaceId, acting.workspace.id));
    expect(usage.map((line) => line.resourceRef)).toContain(
      `${projectId}:server:${target.id}`,
    );

    // A second run finds a cloud server, not an own one.
    await expect(plan(acting, "server.adopt", { id: own.id })).rejects.toThrow(
      /is a cloud server in Dokkr already/,
    );
  });

  it("refuses when no unlabelled x86 cloud server without firewalls has the IPv4", async () => {
    const acting = await member();
    const refusal = async (ipv4: string) => {
      const own = await ownServer(acting, `own-${serverIds.length}`, ipv4);
      return plan(acting, "server.adopt", { id: own.id }).then(
        () => "planned",
        (error: unknown) => (error instanceof Error ? error.message : ""),
      );
    };

    expect(await refusal("203.0.113.99")).toMatch(
      /No cloud server with the IPv4 203\.0\.113\.99/,
    );

    const labelled = await cloudServer("labelled", {
      labels: { "orbit.managed": "true" },
    });
    expect(await refusal(labelled.ipv4 ?? "")).toMatch(
      /already belongs to Dokkr/,
    );

    const arm = await cloudServer("arm", { serverType: "cax11" });
    expect(await refusal(arm.ipv4 ?? "")).toMatch(/is Arm/);

    const guarded = await cloudServer("guarded");
    const firewall = await hetzner.createFirewall({
      name: `${prefix}-theirs`,
      rules: [],
    });
    await hetzner.applyFirewallToServers(firewall.id, [guarded.id]);
    await clock.advance(60_000);
    expect(await refusal(guarded.ipv4 ?? "")).toMatch(/has cloud firewalls/);

    // A server in a project the workspace does not use is not a match.
    // Fake IPs count up per fake, so skip ahead past the IPs this project uses.
    const local = new Set(
      (await hetzner.listServers()).map((server) => server.ipv4),
    );
    let foreign = await cloudServer("foreign", {}, hetznerOf(other));
    while (local.has(foreign.ipv4)) {
      foreign = await cloudServer(
        `foreign-${foreign.id}`,
        {},
        hetznerOf(other),
      );
    }
    expect(await refusal(foreign.ipv4 ?? "")).toMatch(/No cloud server/);
  });

  it("refuses an own server whose agent has not connected", async () => {
    const acting = await member();
    const target = await cloudServer("waiting");
    const { id } = await run(acting, "server.add_own", {
      name: "waiting",
      ipv4: target.ipv4 ?? "",
    });
    serverIds.push(id);
    await expect(plan(acting, "server.adopt", { id })).rejects.toThrow(
      /has not connected yet/,
    );
  });
});
