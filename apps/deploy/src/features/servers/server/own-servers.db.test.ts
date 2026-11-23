import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("own servers (database)", () => {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const clock = createManualClock();
  const fakes = new Map<string, FakeHetzner>();
  // The own-servers project is not in the map: any cloud call for it fails the test.
  const providers = fakeProjectProviders(fakes);
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  const serverIds: string[] = [];
  let projectId = "";
  let m: Awaited<ReturnType<typeof load>>;

  async function load() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createServerOperations } =
      await import("~/features/servers/server/operations");
    const servers = await import("~/features/servers/server/service");
    const apps = await import("~/features/apps/server/service");
    const pool_ = await import("~/features/project-pool/server/service");
    const { AppServer } = await import("~/features/apps/server/schema");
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
    const ops = createServerOperations({
      providers,
      clock: {
        now: () => clock.now(),
        sleep: (ms: number) => clock.advance(ms),
      },
    });
    return {
      db,
      pool,
      operations,
      servers,
      apps,
      projects: pool_,
      AppServer,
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

  // An ordinary user. Nothing here needs the platform owner.
  async function member() {
    const { db, user, Workspace, workspaces, drizzle } = m;
    const id = randomUUID();
    await db
      .insert(user)
      .values({ id, name: "Own server tester", email: `${id}@example.test` });
    userIds.push(id);
    const created = await workspaces.createPersonalWorkspace(db, {
      id,
      name: "Own server tester",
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

  function plan(acting: Member, operation: string, input: unknown) {
    return m.operations.planOperation(
      m.db,
      {
        workspace: acting.workspace,
        actor: acting.actor,
        operation,
        input,
      },
      m.deps,
    );
  }

  async function run(acting: Member, operation: string, input: unknown) {
    const planned = await plan(acting, operation, input);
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
    return executed.result as { id: string; name: string };
  }

  async function addOwn(acting: Member, name: string) {
    const result = await run(acting, "server.add_own", {
      name,
      ipv4: "203.0.113.10",
    });
    serverIds.push(result.id);
    return result;
  }

  function appServerOf(serverResourceId: string) {
    return m.db
      .select()
      .from(m.AppServer)
      .where(m.drizzle.eq(m.AppServer.serverResourceId, serverResourceId))
      .then((rows) => rows[0]);
  }

  const tokenOf = (command: string | undefined) =>
    /Bearer (\S+)"/.exec(command ?? "")?.[1] ?? "";

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "https://dokkr.test");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    m = await load();
    const [project] = await m.db
      .insert(m.HetznerProject)
      .values({
        name: `${prefix}-project`,
        encryptedToken: "v1:x:y:z",
        acceptsWorkspaces: false,
      })
      .returning();
    if (!project) throw new Error("No project row.");
    projectId = project.id;
    fakes.set(projectId, createFakeHetzner({ seed: false, clock }));
  });

  afterAll(async () => {
    const { db, drizzle, pool } = m;
    if (workspaceIds.length > 0) {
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
      .where(drizzle.eq(m.CloudResource.hetznerProjectId, projectId));
    if (workspaceIds.length > 0) {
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

  it("lets any user add a server they run elsewhere as an app server", async () => {
    const acting = await member();
    const { id } = await addOwn(acting, "my-box");

    const [listed] = await m.servers.listServers(m.db, acting.workspace.id, {
      providers,
    });
    expect(listed).toMatchObject({
      id,
      name: "my-box",
      own: true,
      city: "Your server",
      ipv4: "203.0.113.10",
      monthlyCents: null,
    });
    const row = await appServerOf(id);
    expect(row?.attached).toBe(true);
    expect(row?.status).toBe("provisioning");
    // The own-servers project is no Hetzner project: no sync, pricing or admin list sees it.
    const projects = await m.projects.listProjects(m.db);
    expect(projects.some((project) => project.name === "own-servers")).toBe(
      false,
    );
  });

  it("gives a one-time install command whose newest token opens the script", async () => {
    const acting = await member();
    const { id } = await addOwn(acting, "box-2");
    const issue = () =>
      m.servers.issueAttachCommand(m.db, {
        workspaceId: acting.workspace.id,
        userId: acting.user.id,
        serverId: id,
      });

    const first = await issue();
    const second = await issue();
    expect(second?.command).toMatch(
      /^curl -sSL -H "Authorization: Bearer oap_\S+" https:\/\/dokkr\.test\/api\/agent\/install \| bash$/,
    );

    const now = new Date();
    const script = (token: string) =>
      m.apps.attachInstallScript(m.db, {
        bootstrapToken: token,
        now,
        agentSha256: "a".repeat(64),
      });
    expect(await script(tokenOf(first?.command))).toBe(null);
    const opened = await script(tokenOf(second?.command));
    const config =
      /echo '([A-Za-z0-9+/=]+)' \| base64 -d > '\/etc\/orbit\/agent\.json'/.exec(
        opened ?? "",
      )?.[1];
    expect(
      JSON.parse(Buffer.from(config ?? "", "base64").toString("utf8")),
    ).toMatchObject({
      baseUrl: "https://dokkr.test",
      bootstrapToken: tokenOf(second?.command),
    });
    // Memory is unknown before the agent reports, so the script gets 2 GB of swap.
    const setup =
      /echo '([A-Za-z0-9+/=]+)' \| base64 -d > '\/usr\/local\/sbin\/orbit-setup'/.exec(
        opened ?? "",
      )?.[1];
    expect(Buffer.from(setup ?? "", "base64").toString("utf8")).toContain(
      "fallocate -l 2048M /swapfile",
    );
  });

  it("refuses hardware changes, renames locally and removes the server from Dokkr", async () => {
    const acting = await member();
    const { id } = await addOwn(acting, "box-3");

    for (const [operation, input] of [
      ["server.power", { id, command: "reboot" }],
      ["server.enable_backups", { id }],
    ] as const) {
      await expect(plan(acting, operation, input)).rejects.toThrow(
        /does not control the hardware/,
      );
    }

    await run(acting, "server.rename", { id, name: "box-renamed" });
    const [renamed] = await m.servers.listServers(m.db, acting.workspace.id, {
      providers,
    });
    expect(renamed?.name).toBe("box-renamed");

    await m.servers.issueAttachCommand(m.db, {
      workspaceId: acting.workspace.id,
      userId: acting.user.id,
      serverId: id,
    });
    await run(acting, "server.delete", { id });
    expect(
      await m.servers.listServers(m.db, acting.workspace.id, { providers }),
    ).toEqual([]);
    const row = await appServerOf(id);
    expect(row).toMatchObject({
      agentTokenHash: null,
      bootstrapTokenHash: null,
      status: "failed",
    });
  });

  it("gives no install command for an app server Dokkr launched", async () => {
    const acting = await member();
    const fake = fakes.get(projectId);
    if (!fake) throw new Error("No fake.");
    const { createHetznerProvider } =
      await import("~/providers/hetzner/capabilities");
    const { createHetznerClient } = await import("~/providers/hetzner/client");
    const hetzner = createHetznerProvider(
      createHetznerClient({
        token: "test-token",
        baseUrl: "http://hetzner.test/v1",
        fetch: fake.fetch,
      }),
    );
    const created = await hetzner.createServer({
      name: `${prefix}-launched`,
      serverType: "cx23",
      image: "ubuntu-24.04",
      location: "hel1",
    });
    const { recordResource } =
      await import("~/features/cloud-resources/server/service");
    const resource = await recordResource(m.db, {
      workspaceId: acting.workspace.id,
      projectId,
      kind: "server",
      data: created.server,
      name: "launched",
    });
    await m.apps.registerAppServer(m.db, {
      workspaceId: acting.workspace.id,
      serverResourceId: resource.id,
      bootstrapTokenHash: "hash-from-cloud-init",
      now: new Date(),
    });

    await expect(
      m.servers.issueAttachCommand(m.db, {
        workspaceId: acting.workspace.id,
        userId: acting.user.id,
        serverId: resource.id,
      }),
    ).rejects.toThrow(/needs no install command/);
  });
});
