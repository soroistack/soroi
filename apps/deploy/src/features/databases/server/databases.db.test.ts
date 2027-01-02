import { randomUUID } from "node:crypto";
import type { AgentMetrics } from "~/features/databases/agent-protocol";
import type { Actor } from "~/features/operations/operations";
import type { Guards } from "~/features/operations/server/guards";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { MAX_BACKUP_PARTS } from "~/features/databases/agent-protocol";
import { createDatabaseInput } from "~/features/databases/databases";
import { createEncryption } from "~/platform/encryption";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

const AGENT_SHA = "c".repeat(64);
const box = createEncryption([`v1:${Buffer.alloc(32, 9).toString("base64")}`]);
const offsite = {
  s3: {
    endpoint: "https://fsn1.your-objectstorage.com",
    region: "fsn1",
    accessKey: "AKTEST",
    secretKey: "s3-secret-key-value",
    uriStyle: "host" as const,
  },
  bucket: "locked-backups",
  passphrase: "offsite-passphrase-value",
};

function metrics(overrides: Partial<AgentMetrics> = {}): AgentMetrics {
  return {
    collectedAt: new Date().toISOString(),
    postgres: {
      up: true,
      version: "17.6",
      inRecovery: false,
      connections: 3,
      maxConnections: 100,
      databases: [{ name: "app", sizeBytes: 9_000_000 }],
    },
    disk: { path: "/var/lib/postgresql", totalBytes: 20e9, usedBytes: 1e9 },
    ...overrides,
  };
}

describe.skipIf(!databaseUrl)("managed databases (database)", () => {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const clock = createManualClock();
  const fake: FakeHetzner = createFakeHetzner({
    seed: false,
    clock,
    actionDurationMs: 0,
  });
  const fakes = new Map<string, FakeHetzner>();
  // The fake does not keep user data, so the test reads it from the create requests.
  const userDataByName = new Map<string, string>();
  const recordingFetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const request = new Request(input, init);
    if (
      request.method === "POST" &&
      new URL(request.url).pathname.endsWith("/servers")
    ) {
      const body = (await request.clone().json()) as {
        name: string;
        user_data?: string;
      };
      if (body.user_data) userDataByName.set(body.name, body.user_data);
    }
    return fake.fetch(request);
  }) as typeof fetch;
  const quotas: unknown[] = [];
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  let projectId = "";
  let modules: Awaited<ReturnType<typeof load>> | null = null;

  async function load() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const ops = await import("~/features/databases/server/operations");
    const service = await import("~/features/databases/server/service");
    const api = await import("~/features/databases/server/agent-api");
    const testRestore =
      await import("~/features/databases/server/test-restore");
    const jobs = await import("~/features/databases/server/database-jobs");
    const schema = await import("~/features/databases/server/schema");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { UsageInterval } = await import("~/features/billing/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const { AuditEvent } = await import("~/features/audit/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { createPricingCache } =
      await import("~/features/billing/server/pricing-cache");
    const { createServerCatalog } =
      await import("~/features/servers/server/catalog");
    const { createHetznerProvider } =
      await import("~/providers/hetzner/capabilities");
    const { createHetznerClient } = await import("~/providers/hetzner/client");
    const drizzle = await import("drizzle-orm");
    const provider = createHetznerProvider(
      createHetznerClient({ token: "test-token", fetch: fake.fetch }),
    );
    const providers = fakeProjectProviders(fakes);
    const deps = {
      providers,
      clock,
      pricing: createPricingCache({
        fetchPricing: () => provider.getPricing(),
        now: () => clock.now(),
      }),
      catalog: createServerCatalog({ providers }),
      offsite: () => Promise.resolve(offsite),
      secretBox: () => Promise.resolve(box),
      agentBinary: () => Promise.resolve({ sha256: AGENT_SHA }),
      baseUrl: () => Promise.resolve("https://dokkr.test"),
      appEnv: () => Promise.resolve("test"),
    };
    const databaseOps = ops.createDatabaseOperations(deps);
    const tenantOps = {
      server: (
        await import("~/features/servers/server/operations")
      ).createServerOperations(deps),
      firewall: (
        await import("~/features/firewalls/server/operations")
      ).createFirewallOperations(deps),
      volume: (
        await import("~/features/volumes/server/operations")
      ).createVolumeOperations(deps),
      ip: (await import("~/features/ips/server/operations")).createIpOperations(
        deps,
      ),
      network: (
        await import("~/features/networks/server/operations")
      ).createNetworkOperations(deps),
    };
    const tenantServices = {
      servers: await import("~/features/servers/server/service"),
      firewalls: await import("~/features/firewalls/server/service"),
      volumes: await import("~/features/volumes/server/service"),
    };
    const agentApi = api.createAgentApi({
      now: () => new Date(),
      sleep: () => Promise.resolve(),
      secretBox: () => Promise.resolve(box),
      agentBinary: () =>
        Promise.resolve({ path: "/x", sha256: AGENT_SHA, size: 1 }),
      appDeps: () => Promise.reject(new Error("No app servers here.")),
      longPollMs: 0,
      checkEveryMs: 0,
      limits: {
        bootstrap: () => true,
        poll: () => true,
        result: () => true,
        log: () => true,
        appLogs: () => true,
      },
    });
    return {
      db,
      pool,
      operations,
      createDatabaseOperations: ops.createDatabaseOperations,
      service,
      testRestore,
      jobs,
      schema,
      CloudResource,
      UsageInterval,
      HetznerProject,
      Workspace,
      AuditEvent,
      workspaces,
      drizzle,
      provider,
      deps,
      agentApi,
      tenantOps,
      tenantServices,
      operationDeps: {
        registry: createRegistry([
          ...Object.values(databaseOps),
          ...Object.values(tenantOps.server),
          ...Object.values(tenantOps.firewall),
          ...Object.values(tenantOps.volume),
          ...Object.values(tenantOps.ip),
          ...Object.values(tenantOps.network),
        ]),
        guards: {
          checkQuota: (_ctx, draft) => {
            quotas.push(draft.quota);
            return Promise.resolve({ ok: true as const });
          },
          checkSpendCap: () => Promise.resolve({ ok: true as const }),
        } satisfies Guards,
      },
    };
  }

  function get() {
    if (!modules) throw new Error("Not loaded.");
    return modules;
  }

  async function createMember() {
    const { db, Workspace, drizzle } = get();
    const id = randomUUID();
    await identityPeople.createTestPerson({
      id,
      name: "DB tester",
      email: `${id}@example.test`,
    });
    userIds.push(id);
    const created = await identityPeople.createTestWorkspace(db, {
      id,
      name: "DB tester",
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

  async function plan(member: Member, operation: string, input: unknown) {
    const { db, operations, operationDeps } = get();
    return operations.planOperation(
      db,
      { workspace: member.workspace, actor: member.actor, operation, input },
      operationDeps,
    );
  }

  async function runOk(member: Member, operation: string, input: unknown) {
    const { db, operations, operationDeps } = get();
    const planned = await operations.runOperation(
      db,
      { workspace: member.workspace, actor: member.actor, operation, input },
      operationDeps,
    );
    if (!planned.ok) throw new Error(planned.message);
    let executed = "execution" in planned ? planned.execution : null;
    if (!executed) {
      const approved = await operations.approvePlan(db, {
        planId: planned.plan.id,
        workspace: member.workspace,
        user: member.user,
      });
      if (!approved.ok) throw new Error(approved.message);
      executed = await operations.executePlan(
        db,
        {
          planId: planned.plan.id,
          workspace: member.workspace,
          actor: member.actor,
        },
        operationDeps,
      );
    }
    if (!executed.ok)
      throw new Error(`${operation} failed: ${executed.message}`);
    return {
      plan: planned.plan,
      result: executed.result as Record<string, unknown>,
    };
  }

  async function databaseRow(id: string) {
    const { db, schema, drizzle } = get();
    const [row] = await db
      .select()
      .from(schema.ManagedDatabase)
      .where(drizzle.eq(schema.ManagedDatabase.id, id));
    if (!row) throw new Error("No database row.");
    return row;
  }

  async function commandsOf(databaseId: string) {
    const { db, schema, drizzle } = get();
    return db
      .select()
      .from(schema.AgentCommand)
      .where(drizzle.eq(schema.AgentCommand.databaseId, databaseId))
      .orderBy(drizzle.asc(schema.AgentCommand.createdAt));
  }

  // Reads the bootstrap token out of the user data Dokkr sent to the fake, like the agent does on the server.
  function bootstrapTokenOf(serverName: string) {
    const userData = [...userDataByName.entries()].find(([name]) =>
      name.endsWith(serverName),
    )?.[1];
    if (!userData) return null;
    const match =
      /path: \/etc\/dokkr\/agent\.json\n.*\n.*\n {4}content: (\S+)/.exec(
        userData,
      );
    const config = JSON.parse(
      Buffer.from(match?.[1] ?? "", "base64").toString("utf8"),
    ) as { bootstrapToken: string };
    return config.bootstrapToken;
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    modules = await load();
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
    fakes.set(project.id, { ...fake, fetch: recordingFetch });
  });

  afterAll(async () => {
    const {
      db,
      drizzle,
      pool,
      CloudResource,
      Workspace,
      HetznerProject,
      schema,
      UsageInterval,
      AuditEvent,
    } = get();
    if (workspaceIds.length > 0) {
      const ids = await db
        .select({ id: schema.ManagedDatabase.id })
        .from(schema.ManagedDatabase)
        .where(
          drizzle.inArray(schema.ManagedDatabase.workspaceId, workspaceIds),
        );
      if (ids.length > 0) {
        const databaseIds = ids.map((row) => row.id);
        await db
          .delete(schema.DatabaseRestore)
          .where(
            drizzle.inArray(schema.DatabaseRestore.workspaceId, workspaceIds),
          );
        await db
          .delete(schema.DatabaseTestRestore)
          .where(
            drizzle.inArray(schema.DatabaseTestRestore.databaseId, databaseIds),
          );
        await db
          .delete(schema.ManagedDatabase)
          .where(drizzle.inArray(schema.ManagedDatabase.id, databaseIds));
      }
      await db
        .delete(UsageInterval)
        .where(drizzle.inArray(UsageInterval.workspaceId, workspaceIds));
      await db
        .delete(AuditEvent)
        .where(drizzle.inArray(AuditEvent.workspaceId, workspaceIds));
    }
    await db
      .delete(CloudResource)
      .where(drizzle.eq(CloudResource.hetznerProjectId, projectId));
    if (workspaceIds.length > 0)
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    if (userIds.length > 0)
      await identityPeople.deleteTestIdentity({ userIds: userIds });
    await db
      .delete(HetznerProject)
      .where(drizzle.like(HetznerProject.name, `${prefix}%`));
    await pool.end();
    vi.unstubAllEnvs();
  });

  const createInput = { name: "main", location: "fsn1" };

  it("plans a database with server, IPs, volume and included backups, and the database quota", async () => {
    const member = await createMember();
    const planned = await plan(member, "database.create", createInput);
    if (!planned.ok) throw new Error(planned.message);
    const labels = planned.plan.cost.lines.map((line) => line.label);
    expect(labels[0]).toMatch(/^Database server CX23 in Falkenstein/);
    expect(labels.some((label) => label.startsWith("Primary IPv4"))).toBe(true);
    expect(
      labels.some((label) => label.startsWith("20 GB database volume")),
    ).toBe(true);
    expect(planned.plan.cost.lines.at(-1)).toMatchObject({ monthlyCents: 0 });
    expect(planned.plan.cost.lines.at(-1)?.label).toContain("kept 30 days");
    expect(planned.plan.cost.monthlyCents).toBeGreaterThan(0);
    expect(planned.plan.paid).toBe(true);
    expect(quotas.at(-1)).toEqual({
      managedDatabases: 1,
      volumeGb: 20,
      primaryIpv4: 1,
      serverType: "cx23",
    });
    expect(planned.plan.effects.join("\n")).toContain(
      'Create private network "default"',
    );
  });

  it("offers priced sizes for the create form, in every location that has one", async () => {
    const { db, service, deps } = get();
    const member = await createMember();
    const options = await service.getCreateDatabaseOptions(
      db,
      member.workspace,
      deps,
    );
    expect(options.locations).toContainEqual({
      code: "fsn1",
      city: "Falkenstein",
    });
    // No servers yet, so no location is preferred.
    expect(options.defaultLocation).toBe(null);
    const small = options.sizes.find((size) => size.name === "small");
    expect(small).toMatchObject({ serverType: "cx23", volumeGb: 20 });
    expect(small?.cores).toBeGreaterThan(0);
    const planned = await plan(member, "database.create", createInput);
    if (!planned.ok) throw new Error(planned.message);
    expect(
      small?.prices.find((price) => price.location === "fsn1")?.monthlyCents,
    ).toBe(planned.plan.cost.monthlyCents);
  });

  it("refuses a database without the locked bucket and public access without CIDRs", async () => {
    const member = await createMember();
    const unset = get().createDatabaseOperations({
      ...get().deps,
      offsite: () => Promise.resolve(null),
    });
    await expect(
      unset.create.plan(
        { db: get().db, workspace: member.workspace, actor: member.actor },
        createDatabaseInput.parse(createInput),
      ),
    ).rejects.toThrow(/not available yet/);
    await expect(
      plan(member, "database.create", { ...createInput, publicAccess: true }),
    ).rejects.toThrow(/at least one allowed CIDR/);
  });

  describe("a created database", () => {
    let member: Member;
    let databaseId = "";
    let revealId = "";
    let agentToken = "";

    it("provisions network, firewall, volume and server, opens billing and queues the agent's first commands", async () => {
      member = await createMember();
      const { result } = await runOk(member, "database.create", createInput);
      databaseId = String(result.id);
      revealId = String(result.revealId);
      expect(JSON.stringify(result)).not.toMatch(/password"|SCRAM|s3-secret/i);

      const row = await databaseRow(databaseId);
      expect(row).toMatchObject({
        status: "provisioning",
        serverType: "cx23",
        volumeGb: 20,
      });
      expect(
        row.serverResourceId &&
          row.volumeResourceId &&
          row.firewallResourceId &&
          row.networkResourceId,
      ).toBeTruthy();
      expect(row.bootstrapTokenHash).toMatch(/^[0-9a-f]{64}$/);

      const { db, CloudResource, UsageInterval, drizzle } = get();
      const resources = await db
        .select({ kind: CloudResource.kind, name: CloudResource.name })
        .from(CloudResource)
        .where(drizzle.eq(CloudResource.workspaceId, member.workspace.id));
      expect(
        resources.map((entry) => `${entry.kind}:${entry.name}`).sort(),
      ).toEqual(
        expect.arrayContaining([
          "firewall:db-main",
          "network:default",
          "server:db-main",
          "volume:db-main-data",
        ]),
      );
      const usage = await db
        .select({ kind: UsageInterval.kind, ref: UsageInterval.resourceRef })
        .from(UsageInterval)
        .where(drizzle.eq(UsageInterval.workspaceId, member.workspace.id));
      expect(usage.map((entry) => entry.kind).sort()).toEqual([
        "database_server",
        "primary_ipv4",
        "primary_ipv6",
        "volume",
      ]);
      expect(
        usage.find((entry) => entry.kind === "database_server")?.ref,
      ).toMatch(new RegExp(`^${projectId}:server:\\d+$`));

      const commands = await commandsOf(databaseId);
      expect(commands.map((command) => command.type)).toEqual([
        "applyAccessConfig",
        "createUser",
        "createDatabase",
      ]);
      expect(commands[1]?.payload).not.toHaveProperty("password");
      expect(typeof commands[1]?.payload.encryptedPassword).toBe("string");

      const hetznerId = Number(
        (
          await get()
            .db.select()
            .from(CloudResource)
            .where(drizzle.eq(CloudResource.id, row.serverResourceId ?? ""))
        ).at(0)?.hetznerId,
      );
      const server = await get().provider.getServer(hetznerId);
      // The egress guard plus the database firewall. Any applied firewall drops other inbound traffic.
      expect(server?.firewallIds).toHaveLength(2);
      expect(server?.volumeIds).toHaveLength(1);
      expect(server?.privateNetworks).toHaveLength(1);
    });

    it("locks the database's server, firewall, volume and IPs against tenant operations", async () => {
      const { db, CloudResource, drizzle, tenantOps, tenantServices, deps } =
        get();
      const managed = await db
        .select({ id: CloudResource.id, kind: CloudResource.kind })
        .from(CloudResource)
        .where(drizzle.eq(CloudResource.managedBy, `database:${databaseId}`));
      expect(managed.map((row) => row.kind).sort()).toEqual([
        "firewall",
        "primary_ip",
        "primary_ip",
        "server",
        "volume",
      ]);
      const idOf = (kind: string) =>
        managed.find((row) => row.kind === kind)?.id ?? "";
      const row = await databaseRow(databaseId);
      const refusal =
        /This is part of managed database "main"\. Manage it on its database page\./;

      const attempts: [string, unknown][] = [
        ["server.delete", { id: idOf("server") }],
        ["server.power", { id: idOf("server"), command: "reboot" }],
        ["server.rebuild", { id: idOf("server"), image: "ubuntu-24.04" }],
        ["firewall.delete", { firewallId: idOf("firewall") }],
        ["firewall.setRules", { firewallId: idOf("firewall"), rules: [] }],
        ["volume.detach", { id: idOf("volume") }],
        ["volume.resize", { id: idOf("volume"), sizeGb: 50 }],
        ["primary_ip.delete", { primaryIpId: idOf("primary_ip") }],
        [
          "network.detachServer",
          { networkId: row.networkResourceId, serverId: idOf("server") },
        ],
      ];
      for (const [operation, input] of attempts) {
        await expect(plan(member, operation, input), operation).rejects.toThrow(
          refusal,
        );
      }

      // Execute checks again, so a plan made before the lock cannot run either.
      const ctx = {
        db,
        workspace: member.workspace,
        actor: member.actor,
        planId: randomUUID(),
        trackActions: () => Promise.resolve(),
      };
      await expect(
        tenantOps.server.remove.execute(ctx, { id: idOf("server") }),
      ).rejects.toThrow(refusal);
      await expect(
        tenantOps.volume.detach.execute(ctx, { id: idOf("volume") }),
      ).rejects.toThrow(refusal);
      await expect(
        tenantOps.firewall.remove.execute(ctx, {
          firewallId: idOf("firewall"),
          serverIds: [idOf("server")],
        }),
      ).rejects.toThrow(refusal);

      // Tenant lists and pickers leave them out. The database page shows them instead.
      const servers = await tenantServices.servers.listServers(
        db,
        member.workspace.id,
        deps,
      );
      expect(servers.some((server) => server.id === idOf("server"))).toBe(
        false,
      );
      const volumes = await tenantServices.volumes.listVolumes(
        db,
        member.workspace.id,
        deps.pricing,
      );
      expect(volumes.some((volume) => volume.id === idOf("volume"))).toBe(
        false,
      );
      const firewalls = await tenantServices.firewalls.listFirewalls(
        db,
        member.workspace.id,
      );
      expect(
        firewalls.some((firewall) => firewall.id === idOf("firewall")),
      ).toBe(false);
      const targets = await tenantServices.volumes.listAttachTargets(
        db,
        member.workspace.id,
      );
      expect(targets.some((server) => server.id === idOf("server"))).toBe(
        false,
      );
    });

    it("lets the agent bootstrap exactly once and stores only token hashes", async () => {
      const { db, agentApi } = get();
      const token = bootstrapTokenOf("db-main");
      expect(token).toMatch(/^odb_/);
      expect(
        (
          await agentApi.bootstrap(db, {
            body: {
              bootstrapToken: "odb_wrong-token-0123456789",
              agentVersion: "0.1.0",
              mode: "database",
            },
            ip: "1.2.3.4",
          })
        ).status,
      ).toBe(401);
      // A database token cannot bootstrap a test-restore worker.
      expect(
        (
          await agentApi.bootstrap(db, {
            body: {
              bootstrapToken: token,
              agentVersion: "0.1.0",
              mode: "test-restore",
            },
            ip: "1.2.3.4",
          })
        ).status,
      ).toBe(401);
      const first = await agentApi.bootstrap(db, {
        body: {
          bootstrapToken: token,
          agentVersion: "0.1.0",
          mode: "database",
        },
        ip: "1.2.3.4",
      });
      expect(first.status).toBe(200);
      agentToken = (first.body as { agentToken: string }).agentToken;
      expect(agentToken).toMatch(/^oat_/);
      const again = await agentApi.bootstrap(db, {
        body: {
          bootstrapToken: token,
          agentVersion: "0.1.0",
          mode: "database",
        },
        ip: "1.2.3.4",
      });
      expect(again.status).toBe(401);
      const row = await databaseRow(databaseId);
      expect(row.bootstrapTokenHash).toBeNull();
      expect(row.agentTokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(row)).not.toContain(agentToken);
    });

    it("refuses polls without a valid token", async () => {
      const { db, agentApi } = get();
      expect(
        (await agentApi.poll(db, { authorization: null, body: {} })).status,
      ).toBe(401);
      expect(
        (
          await agentApi.poll(db, {
            authorization: "Bearer oat_not-a-real-token-0123456789",
            body: {},
          })
        ).status,
      ).toBe(401);
      expect(
        (
          await agentApi.result(db, {
            authorization: "Bearer oat_not-a-real-token-0123456789",
            body: {},
          })
        ).status,
      ).toBe(401);
    });

    it("sends commands only after setup, decrypted, and marks the database available when they are done", async () => {
      const { db, agentApi } = get();
      const auth = `Bearer ${agentToken}`;
      const poll = (body: Record<string, unknown>) =>
        agentApi.poll(db, {
          authorization: auth,
          body: {
            agentVersion: "0.1.0",
            binarySha256: AGENT_SHA,
            metrics: null,
            running: [],
            setup: { state: "done", step: "done" },
            ...body,
          },
        });
      const early = await poll({
        setup: { state: "running", step: "packages" },
      });
      expect(early.body).toEqual({ commands: [], update: null });
      expect((await databaseRow(databaseId)).setupState).toBe(
        "running:packages",
      );

      const ready = await poll({ metrics: metrics() });
      const commands = (
        ready.body as {
          commands: {
            id: string;
            command: { type: string; password?: string };
          }[];
        }
      ).commands;
      expect(commands.map((entry) => entry.command.type)).toEqual([
        "applyAccessConfig",
        "createUser",
        "createDatabase",
      ]);
      const password = commands[1]?.command.password ?? "";
      expect(password).toHaveLength(43);
      // Still provisioning: commands are out but not done.
      expect((await databaseRow(databaseId)).status).toBe("provisioning");

      // An agent with an old binary is told to update.
      const outdated = await poll({ binarySha256: "d".repeat(64) });
      expect((outdated.body as { update: unknown }).update).toEqual({
        sha256: AGENT_SHA,
        path: "/api/agent/binary",
      });

      for (const entry of commands) {
        const reported = await agentApi.result(db, {
          authorization: auth,
          body: {
            commandId: entry.id,
            ok: true,
            error: null,
            output: { kind: "none" },
          },
        });
        expect(reported.status).toBe(200);
      }
      const done = await commandsOf(databaseId);
      expect(done.every((command) => command.status === "done")).toBe(true);
      expect(done[1]?.payload).not.toHaveProperty("encryptedPassword");

      await poll({ metrics: metrics() });
      expect((await databaseRow(databaseId)).status).toBe("available");

      // The reveal shows the same password the agent set, once, to the planner only.
      const { service } = get();
      const stranger = await createMember();
      expect(
        await service.revealCredentials(
          db,
          {
            workspaceId: member.workspace.id,
            userId: stranger.user.id,
            revealId,
          },
          box,
        ),
      ).toBeNull();
      const revealed = await service.revealCredentials(
        db,
        { workspaceId: member.workspace.id, userId: member.user.id, revealId },
        box,
      );
      expect(revealed?.password).toBe(password);
      expect(revealed?.uri).toContain("sslmode=require");
      expect(
        await service.revealCredentials(
          db,
          {
            workspaceId: member.workspace.id,
            userId: member.user.id,
            revealId,
          },
          box,
        ),
      ).toBeNull();

      const info = await service.getConnectionInfo(
        db,
        member.workspace.id,
        databaseId,
      );
      expect(info).toMatchObject({
        port: 5432,
        database: "app",
        user: "app_admin",
        sslmode: "require",
      });
      expect(JSON.stringify(info)).not.toContain(password);
      await expect(
        service.getConnectionInfo(db, stranger.workspace.id, databaseId),
      ).rejects.toThrow(/not found/i);
    });

    it("backs up once a night, records the result and restores only into a new database", async () => {
      const { db, agentApi, service, schema, drizzle, deps, jobs } = get();
      await expect(
        plan(member, "database.restore", { id: databaseId, name: "main-copy" }),
      ).rejects.toThrow(/no finished backup yet/);

      const now = new Date();
      await jobs.runNightlyBackups(db, deps, now);
      await jobs.runNightlyBackups(db, deps, now);
      const queued = (await commandsOf(databaseId)).filter(
        (command) => command.type === "backupNow",
      );
      expect(queued).toHaveLength(1);
      expect(JSON.stringify(queued[0]?.payload)).not.toMatch(
        /offsite-passphrase|X-Amz-Signature/,
      );
      await expect(
        plan(member, "database.backup_now", { id: databaseId }),
      ).rejects.toThrow(/already running/);

      const auth = `Bearer ${agentToken}`;
      const polled = await agentApi.poll(db, {
        authorization: auth,
        body: {
          agentVersion: "0.1.0",
          binarySha256: AGENT_SHA,
          running: [],
          setup: { state: "done", step: "done" },
          metrics: metrics(),
        },
      });
      const [envelope] = (
        polled.body as {
          commands: {
            id: string;
            command: { type: string; urls: string; passphrase: string };
          }[];
        }
      ).commands;
      expect(envelope?.command.passphrase).toBe(offsite.passphrase);
      const uploads = envelope?.command.urls.split("\n") ?? [];
      expect(uploads).toHaveLength(MAX_BACKUP_PARTS);
      expect(uploads[1]).toMatch(
        new RegExp(
          `^https://locked-backups\\.fsn1\\.your-objectstorage\\.com/databases/${databaseId}/.+\\.sql\\.gpg\\.part01\\?`,
        ),
      );
      await agentApi.result(db, {
        authorization: auth,
        body: {
          commandId: envelope?.id,
          ok: true,
          error: null,
          output: { kind: "backup", sizeBytes: 5_000_000_000, parts: 2 },
        },
      });
      const { backups } = await service.getBackups(
        db,
        member.workspace.id,
        databaseId,
      );
      expect(backups).toHaveLength(1);
      expect(backups[0]).toMatchObject({
        status: "uploaded",
        sizeBytes: 5_000_000_000,
      });
      const [listed] = (
        await service.listDatabaseRows(db, member.workspace.id, deps)
      ).filter((row) => row.id === databaseId);
      expect(listed?.lastBackupAt).toEqual(backups[0]?.finishedAt);
      expect(listed?.monthlyCents).toBeGreaterThan(0);

      await expect(
        plan(member, "database.restore", {
          id: databaseId,
          name: "main-copy",
          backupId: randomUUID(),
        }),
      ).rejects.toThrow(/does not exist or is too old/);
      await expect(
        plan(member, "database.restore", { id: databaseId, name: "main" }),
      ).rejects.toThrow(/already exists/);

      const { result } = await runOk(member, "database.restore", {
        id: databaseId,
        name: "main-copy",
      });
      expect(result.id).not.toBe(databaseId);
      const copy = await databaseRow(String(result.id));
      const source = await databaseRow(databaseId);
      expect(copy).toMatchObject({
        status: "restoring",
        restoredFromId: databaseId,
        name: "main-copy",
      });
      expect(copy.serverResourceId).not.toBe(source.serverResourceId);
      expect(copy.volumeResourceId).not.toBe(source.volumeResourceId);
      expect(source.status).toBe("available");
      const [restoreCommand] = await commandsOf(copy.id);
      expect(restoreCommand?.type).toBe("restore");
      const sources = box
        .decrypt(String(restoreCommand?.payload.encryptedUrls))
        .split("\n");
      expect(sources).toHaveLength(2);
      expect(sources[1]).toContain(`/databases/${databaseId}/`);
      const restores = await db
        .select()
        .from(schema.DatabaseRestore)
        .where(drizzle.eq(schema.DatabaseRestore.targetDatabaseId, copy.id));
      expect(restores[0]).toMatchObject({
        sourceDatabaseId: databaseId,
        backupId: backups[0]?.id,
        status: "provisioning",
      });

      const sourceDetail = await service.getDatabaseDetail(
        db,
        member.workspace.id,
        databaseId,
        deps,
      );
      expect(sourceDetail.restores[0]).toMatchObject({
        targetDatabaseId: copy.id,
        targetName: "main-copy",
        targetStatus: "restoring",
      });
      const copyDetail = await service.getDatabaseDetail(
        db,
        member.workspace.id,
        copy.id,
        deps,
      );
      expect(copyDetail.restoredFrom).toEqual({
        id: databaseId,
        name: "main",
        status: "available",
      });

      // Switch-over needs the copy to be available first.
      await expect(
        plan(member, "database.switch_over", { id: copy.id }),
      ).rejects.toThrow(/Wait until the restore is done/);
      await expect(
        plan(member, "database.switch_over", { id: databaseId }),
      ).rejects.toThrow(/not a restored database/);
    });

    it("schedules a test restore on a Soroi Deploy-owned worker and records its result", async () => {
      const {
        db,
        testRestore,
        schema,
        drizzle,
        agentApi,
        CloudResource,
        AuditEvent,
        deps,
      } = get();
      const row = await databaseRow(databaseId);
      const started = await testRestore.startTestRestore(
        db,
        row,
        deps,
        new Date(),
      );
      if (!started.ok) throw new Error(started.reason);
      const [test] = await db
        .select()
        .from(schema.DatabaseTestRestore)
        .where(
          drizzle.eq(schema.DatabaseTestRestore.id, started.testRestoreId),
        );
      expect(test).toMatchObject({
        status: "scheduled",
      });
      const [worker] = await db
        .select()
        .from(CloudResource)
        .where(drizzle.eq(CloudResource.id, test?.workerResourceId ?? ""));
      expect(worker?.workspaceId).toBeNull();
      const [queued] = await db
        .select()
        .from(schema.AgentCommand)
        .where(
          drizzle.eq(schema.AgentCommand.testRestoreId, started.testRestoreId),
        );
      expect(queued?.type).toBe("testRestore");
      expect(queued?.databaseId).toBeNull();

      const token =
        bootstrapTokenOf(
          `dokkr-test-restore-${started.testRestoreId.slice(0, 8)}`,
        ) ?? "";
      expect(
        (
          await agentApi.bootstrap(db, {
            body: {
              bootstrapToken: token,
              agentVersion: "0.1.0",
              mode: "database",
            },
            ip: "x",
          })
        ).status,
      ).toBe(401);
      const boot = await agentApi.bootstrap(db, {
        body: {
          bootstrapToken: token,
          agentVersion: "0.1.0",
          mode: "test-restore",
        },
        ip: "x",
      });
      const workerAuth = `Bearer ${(boot.body as { agentToken: string }).agentToken}`;
      const polled = await agentApi.poll(db, {
        authorization: workerAuth,
        body: {
          agentVersion: "0.1.0",
          binarySha256: AGENT_SHA,
          metrics: null,
          running: [],
          setup: { state: "done", step: "done" },
        },
      });
      const [envelope] = (
        polled.body as {
          commands: {
            id: string;
            command: {
              type: string;
              urls: string;
            };
          }[];
        }
      ).commands;
      expect(envelope?.command.type).toBe("testRestore");
      expect(envelope?.command.urls.split("\n")).toHaveLength(2);
      const reported = await agentApi.result(db, {
        authorization: workerAuth,
        body: {
          commandId: envelope?.id,
          ok: true,
          error: null,
          output: {
            kind: "testRestore",
            tables: 2,
            rows: 10,
          },
        },
      });
      expect(reported.status).toBe(200);
      const [finished] = await db
        .select()
        .from(schema.DatabaseTestRestore)
        .where(
          drizzle.eq(schema.DatabaseTestRestore.id, started.testRestoreId),
        );
      expect(finished).toMatchObject({
        status: "passed",
        checkedTables: 2,
        checkedRows: 10,
        error: null,
      });
      expect((await databaseRow(databaseId)).lastTestRestoreAt).not.toBeNull();
      const events = await db
        .select({ type: AuditEvent.type })
        .from(AuditEvent)
        .where(
          drizzle.and(
            drizzle.eq(AuditEvent.workspaceId, member.workspace.id),
            drizzle.eq(AuditEvent.type, "database.test_restore_passed"),
          ),
        );
      expect(events).toHaveLength(1);
      // The finished worker loses its token, and the cleanup deletes its server.
      expect(
        (await agentApi.poll(db, { authorization: workerAuth, body: {} }))
          .status,
      ).toBe(401);
      await testRestore.cleanUpTestRestores(db, deps, new Date());
      const [gone] = await db
        .select()
        .from(CloudResource)
        .where(drizzle.eq(CloudResource.id, test?.workerResourceId ?? ""));
      expect(gone?.goneAt).not.toBeNull();
      expect(
        fake.state.servers.some((entry) =>
          entry.name.startsWith("dokkr-test-restore-"),
        ),
      ).toBe(false);
    });

    it("marks a silent agent degraded", async () => {
      const { db, jobs, schema, drizzle } = get();
      await db
        .update(schema.ManagedDatabase)
        .set({ lastHeartbeatAt: new Date(Date.now() - 10 * 60_000) })
        .where(drizzle.eq(schema.ManagedDatabase.id, databaseId));
      await jobs.detectStaleAgents(db, new Date());
      expect(await databaseRow(databaseId)).toMatchObject({
        status: "degraded",
        statusMessage: "The Soroi Deploy agent stopped reporting.",
      });
      await db
        .update(schema.ManagedDatabase)
        .set({
          status: "available",
          statusMessage: null,
          lastHeartbeatAt: new Date(),
        })
        .where(drizzle.eq(schema.ManagedDatabase.id, databaseId));
    });

    it("queues agent commands for day-two operations, with one-time reveals for new passwords", async () => {
      const rotated = await runOk(member, "database.rotate_password", {
        id: databaseId,
      });
      expect(rotated.plan.destructive).toBe(true);
      const user = await runOk(member, "database.create_user", {
        id: databaseId,
        role: "reader",
        database: "app",
      });
      await runOk(member, "database.create_database", {
        id: databaseId,
        database: "reports",
      });
      await runOk(member, "database.backup_now", {
        id: databaseId,
      });
      await runOk(member, "database.restart", { id: databaseId });
      expect(rotated.result.revealId).toBeTruthy();
      expect(user.result.revealId).toBeTruthy();
      const types = (await commandsOf(databaseId))
        .slice(-5)
        .map((command) => command.type);
      expect(types).toEqual([
        "rotatePassword",
        "createUser",
        "createDatabase",
        "backupNow",
        "restart",
      ]);
      expect(
        await plan(member, "database.create_user", {
          id: databaseId,
          role: "postgres",
        }),
      ).toMatchObject({ ok: false, reason: "invalid_input" });
    });

    it("opens public access on the firewall and through the agent", async () => {
      const { db, CloudResource, drizzle } = get();
      await runOk(member, "database.set_public_access", {
        id: databaseId,
        publicAccess: true,
        allowedCidrs: ["203.0.113.0/24"],
      });
      const row = await databaseRow(databaseId);
      expect(row).toMatchObject({
        publicAccess: true,
        allowedCidrs: ["203.0.113.0/24"],
      });
      const [firewall] = await db
        .select()
        .from(CloudResource)
        .where(drizzle.eq(CloudResource.id, row.firewallResourceId ?? ""));
      expect(JSON.stringify(firewall?.data)).toContain("203.0.113.0/24");
      const last = (await commandsOf(databaseId)).at(-1);
      expect(last).toMatchObject({
        type: "applyAccessConfig",
        payload: { publicAccess: true, allowedCidrs: ["203.0.113.0/24"] },
      });
    });

    it("deletes the database, closes billing and keeps backups for the retention period", async () => {
      const { db, UsageInterval, drizzle } = get();
      const planned = await plan(member, "database.delete", { id: databaseId });
      if (!planned.ok) throw new Error(planned.message);
      expect(planned.plan.destructive).toBe(true);
      expect(planned.plan.effects.join("\n")).toContain(
        "Keep each backup until it is 30 days old",
      );
      await runOk(member, "database.delete", { id: databaseId });
      const row = await databaseRow(databaseId);
      expect(row).toMatchObject({ status: "deleted", agentTokenHash: null });
      expect(row.backupsExpireAt?.getTime()).toBeGreaterThan(
        Date.now() + 29 * 86_400_000,
      );
      const sourceServer = (await commandsOf(databaseId)).every(
        (command) => command.status !== "pending",
      );
      expect(sourceServer).toBe(true);
      const open = await db
        .select({ ref: UsageInterval.resourceRef })
        .from(UsageInterval)
        .where(
          drizzle.and(
            drizzle.eq(UsageInterval.workspaceId, member.workspace.id),
            drizzle.isNull(UsageInterval.endedAt),
          ),
        );
      // Only the restored copy is still billed.
      expect(open).toHaveLength(4);
    });
  });
});
