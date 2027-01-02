import type { LoadedAppDeps } from "~/features/apps/server/app-deps";
import type { WorkspaceRole } from "~/features/workspaces/workspaces";
import type { TRPCContext } from "~/platform/trpc";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { MANAGERS_ONLY } from "~/features/workspaces/member-access";

const databaseUrl = process.env.TEST_DATABASE_URL;

// The role rules in full. A new operation or mutation fails the test until it is on a list here.
const MEMBER_OPERATIONS = ["app.deploy", "app.restart", "app.rollback"];
// Paid and destructive ones wait for an owner or admin. The rest are refused.
const MANAGER_OPERATIONS = [
  "ssh_key.create",
  "ssh_key.delete",
  "server.create",
  "server.power",
  "server.rebuild",
  "server.resize",
  "server.rename",
  "server.enable_backups",
  "server.disable_backups",
  "server.delete",
  "volume.create",
  "volume.attach",
  "volume.detach",
  "volume.resize",
  "volume.rename",
  "volume.delete",
  "snapshot.create",
  "snapshot.rename",
  "snapshot.delete",
  "snapshot.restore",
  "snapshot.convert_backup",
  "placement_group.create",
  "placement_group.delete",
  "network.create",
  "network.addSubnet",
  "network.deleteSubnet",
  "network.attachServer",
  "network.detachServer",
  "network.rename",
  "network.delete",
  "firewall.create",
  "firewall.setRules",
  "firewall.apply",
  "firewall.remove",
  "firewall.rename",
  "firewall.delete",
  "primary_ip.create",
  "primary_ip.assign",
  "primary_ip.unassign",
  "primary_ip.setReverseDns",
  "primary_ip.delete",
  "floating_ip.create",
  "floating_ip.assign",
  "floating_ip.unassign",
  "floating_ip.setReverseDns",
  "floating_ip.delete",
  "database.create",
  "database.delete",
  "database.restart",
  "database.resize",
  "database.rotate_password",
  "database.create_database",
  "database.create_user",
  "database.set_public_access",
  "database.backup_now",
  "database.restore",
  "database.switch_over",
  "zone.create",
  "zone.import",
  "zone.delete",
  "dns_record.set",
  "dns_record.delete",
  "domain.purchase",
  "domain.renew",
  "domain.set_auto_renew",
  "domain.transfer_in",
  "domain.suspend",
  "load_balancer.create",
  "load_balancer.delete",
  "load_balancer.change_type",
  "load_balancer.change_algorithm",
  "load_balancer.add_target",
  "load_balancer.remove_target",
  "load_balancer.add_service",
  "load_balancer.update_service",
  "load_balancer.delete_service",
  "certificate.create",
  "certificate.upload",
  "certificate.delete",
  "storage_box.create",
  "storage_box.delete",
  "storage_box.change_type",
  "storage_box.reset_password",
  "storage_box.update_access_settings",
  "storage_box.create_subaccount",
  "storage_box.delete_subaccount",
  "storage_box.create_snapshot",
  "storage_box.delete_snapshot",
  "storage_box.enable_snapshot_plan",
  "storage_box.disable_snapshot_plan",
  "app.create",
  "app.update_settings",
  "app.change_source",
  "app.connect_ci",
  "app.set_env",
  "app.unset_env",
  "app.add_domain",
  "app.remove_domain",
  "app.stop",
  "app.delete",
  "app.move",
  "app.add_database",
  "app.remove_database",
  "app.rotate_database_password",
  "app.share_database",
  "app.unshare_database",
  "app.bucket_attach",
  "app.bucket_detach",
  "postgres.backup_now",
  "postgres.restore_copy",
  "postgres.copy_database_from_restore",
  "postgres.drop_restore",
  "postgres.reset_backup_access",
  "postgres.remove_instance",
  "bucket.create",
  "bucket.delete",
  "patch.postgres",
  "patch.reboot",
  "project.setup",
];

const MEMBER_MUTATIONS = [
  "certificates.refresh",
  "dns.exportZonefile",
  "dns.refresh",
  "operations.plan",
  "operations.approve",
  "operations.reject",
  "operations.execute",
  "servers.refresh",
  "storageBoxes.refresh",
];
const MANAGER_MUTATIONS = [
  "appDatabases.reveal",
  "appLogs.clear",
  "apps.git.disconnect",
  "apps.setEnv",
  "apps.createDeployToken",
  "apps.createCiToken",
  "apps.setCiTokenApps",
  "apps.revokeCiToken",
  "apps.setRegistryCredentials",
  "billing.startCardSetup",
  "billing.refreshCard",
  "billing.addTestCard",
  "billing.setSpendCap",
  "billing.setBusinessDetails",
  "certificates.upload",
  "domains.saveContact",
  "domains.payForPlan",
  "domains.confirmTransfer",
  "domains.revealAuthCode",
  "databases.revealCredentials",
  "operations.approveMany",
  "operations.rejectMany",
  "sdkKeys.create",
  "sdkKeys.revoke",
  "servers.queueForStock",
  "servers.cancelStockWait",
  "storageBoxes.revealPassword",
  "workspaces.setApprovalLevel",
];
// Every feature with changes has these two. The engine decides who may plan what.
const PLAN_FEATURES = [
  "appDatabases",
  "apps",
  "buckets",
  "certificates",
  "dns",
  "domains",
  "databases",
  "firewalls",
  "ips",
  "loadBalancers",
  "networks",
  "patching",
  "placementGroups",
  "projects",
  "servers",
  "snapshots",
  "sshKeys",
  "storageBoxes",
  "volumes",
];
// For the platform's operator only, whatever the workspace role.
const OPERATOR_MUTATIONS = [
  "admin.projects.add",
  "admin.projects.update",
  "admin.projects.replaceToken",
  "admin.workspaces.suspend",
  "admin.workspaces.reactivate",
  "admin.workspaces.powerOffServers",
  "admin.workspaces.setQuotaOverride",
  "admin.workspaces.setSpendLimits",
  "backupBoxes.register",
  "backupBoxes.create",
  "backupBoxes.update",
  "domains.admin.setUsdEurRate",
  "domains.admin.setSpendCap",
  "domains.admin.suspend",
];

const FREE = { paid: false, destructive: false };
const DELETES = { paid: false, destructive: true };
const COSTS = { paid: true, destructive: false };
const SENSITIVE = { ...FREE, sensitive: "Needs approval." };

describe.skipIf(!databaseUrl)("workspace roles (database)", () => {
  let modules: Awaited<ReturnType<typeof loadModules>>;
  let workspaceId: string;
  const people = {} as Record<"owner" | "admin" | "member", string>;

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const trpc = await import("~/platform/trpc");
    const { appRouter } = await import("~/platform/root-router");
    const { operationRegistry, createRegistry } =
      await import("~/features/operations/server/registry");
    const service = await import("~/features/operations/server/service");
    const { defineOperation, FREE: noCost } =
      await import("~/features/operations/server/define-operation");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const { eq } = await import("drizzle-orm");
    const { z } = await import("zod/v4");
    return {
      db,
      pool,
      appRouter,
      operationRegistry,
      createRegistry,
      service,
      defineOperation,
      noCost,
      Workspace,
      eq,
      z,
      createCaller: trpc.createCallerFactory(appRouter),
    };
  }

  // The real operation names on stand-ins that say themselves whether they cost or delete.
  function engineDeps() {
    const { createRegistry, defineOperation, noCost, operationRegistry, z } =
      modules;
    return {
      registry: createRegistry(
        [...operationRegistry.keys()].map((name) =>
          defineOperation({
            name,
            description: "Test operation.",
            input: z.object({
              paid: z.boolean(),
              destructive: z.boolean(),
              sensitive: z.string().optional(),
            }),
            plan: (_ctx, input) =>
              Promise.resolve({
                summary: name,
                effects: [name],
                ...input,
                cost: noCost,
                subject: { type: "app", id: null, label: name },
              }),
            execute: () => Promise.resolve({ ran: true }),
          }),
        ),
      ),
      guards: {
        checkQuota: () => Promise.resolve({ ok: true as const }),
        checkSpendCap: () => Promise.resolve({ ok: true as const }),
      },
    };
  }

  async function plan(
    role: WorkspaceRole,
    operation: string,
    input: typeof FREE & { sensitive?: string },
  ) {
    const workspace = await modules.db.query.Workspace.findFirst({
      where: modules.eq(modules.Workspace.id, workspaceId),
    });
    if (!workspace) throw new Error("The test workspace is missing.");
    const args = {
      workspace,
      actor: { type: "user" as const, userId: people[role] },
      user: { id: people[role] },
    };
    const planned = await modules.service.planOperation(
      modules.db,
      { ...args, operation, input },
      engineDeps(),
    );
    return { ...args, planned };
  }

  async function outcomeOf(
    role: WorkspaceRole,
    operation: string,
    input: typeof FREE & { sensitive?: string },
  ) {
    const { planned } = await plan(role, operation, input);
    return planned.ok ? planned.decision.outcome : planned.message;
  }

  function callAs(role: WorkspaceRole) {
    const id = people[role];
    const context: TRPCContext = {
      db: modules.db,
      headers: new Headers(),
      session: {
        user: {
          id,
          name: role,
          email: `${id}@example.test`,
          emailVerified: true,
        },
        session: {
          id,
          method: "password",
          workspaceId,
          reauthAt: new Date(),
          providerEmail: null,
        },
      },
      connectionParams: null,
    };
    const caller = modules.createCaller(context);
    // Every call has no input, so a call that passes the role check stops at the input check.
    return async (path: string) => {
      const procedure = path
        .split(".")
        .reduce<unknown>(
          (router, key) => (router as Record<string, unknown>)[key],
          caller,
        ) as () => Promise<unknown>;
      try {
        await procedure();
        return "ran";
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    };
  }

  function mutations() {
    const procedures = modules.appRouter._def.procedures as unknown as Record<
      string,
      { _def: { type: string } }
    >;
    return Object.entries(procedures)
      .filter(([, procedure]) => procedure._def.type === "mutation")
      .map(([path]) => path);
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
    const owner = await identityPeople.createTestPerson({ name: "Owner" });
    const workspace = await identityPeople.createTestWorkspace(
      modules.db,
      owner,
    );
    workspaceId = workspace.id;
    people.owner = owner.id;
    for (const role of ["admin", "member"] as const) {
      const person = await identityPeople.createTestPerson({ name: role });
      await identityPeople.addTestMember(workspaceId, person.id, role);
      people[role] = person.id;
    }
  });

  afterAll(async () => {
    const { db, eq, pool, Workspace } = modules;
    await db.delete(Workspace).where(eq(Workspace.id, workspaceId));
    await identityPeople.deleteTestIdentity({
      userIds: Object.values(people),
      workspaceIds: [workspaceId],
    });
    await identityPeople.closeTestIdentity();
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("lists every operation and mutation", () => {
    expect([...modules.operationRegistry.keys()].sort()).toEqual(
      [...MEMBER_OPERATIONS, ...MANAGER_OPERATIONS].sort(),
    );
    expect(mutations().sort()).toEqual(
      [
        ...MEMBER_MUTATIONS,
        ...MANAGER_MUTATIONS,
        ...OPERATOR_MUTATIONS,
        ...PLAN_FEATURES.flatMap((name) => [`${name}.plan`, `${name}.confirm`]),
      ].sort(),
    );
  });

  it("lets members run only deploy, restart and rollback", async () => {
    for (const operation of MEMBER_OPERATIONS) {
      expect(await outcomeOf("member", operation, FREE)).toBe("auto");
    }
    for (const operation of MANAGER_OPERATIONS) {
      expect
        .soft(await outcomeOf("member", operation, FREE), operation)
        .toBe(MANAGERS_ONLY);
      expect
        .soft(await outcomeOf("admin", operation, FREE), operation)
        .toBe("auto");
    }
  });

  it("holds every paid or destructive plan of a member for an owner or admin", async () => {
    for (const operation of [...MEMBER_OPERATIONS, ...MANAGER_OPERATIONS]) {
      const held =
        operation === "domain.transfer_in" ? MANAGERS_ONLY : "await_approval";
      expect
        .soft(await outcomeOf("member", operation, DELETES), operation)
        .toBe(held);
      expect
        .soft(await outcomeOf("member", operation, COSTS), operation)
        .toBe(held);
      expect
        .soft(await outcomeOf("admin", operation, DELETES), operation)
        .toBe("confirm");
    }
  }, 30_000);

  // app.deploy with a chosen commit is sensitive: GitHub also serves the commits of forks.
  it("holds a member's sensitive plan for an owner or admin", async () => {
    const asked = await plan("member", "app.deploy", SENSITIVE);
    if (!asked.planned.ok) throw new Error(asked.planned.message);
    expect(asked.planned.decision.outcome).toBe("await_approval");
    expect(
      await modules.service.approvePlan(modules.db, {
        workspace: asked.workspace,
        user: asked.user,
        planId: asked.planned.plan.id,
      }),
    ).toMatchObject({ ok: false, message: MANAGERS_ONLY });
    expect(await outcomeOf("member", "app.create", SENSITIVE)).toBe(
      MANAGERS_ONLY,
    );
    expect(await outcomeOf("admin", "app.deploy", SENSITIVE)).toBe("auto");
  });

  it("lets only owners and admins approve and run a member's plan", async () => {
    const asked = await plan("member", "server.delete", DELETES);
    if (!asked.planned.ok) throw new Error(asked.planned.message);
    const planId = asked.planned.plan.id;
    const { workspace, actor, user } = asked;
    const { approvePlan, decidePlans, executePlan } = modules.service;
    const refused = { ok: false, message: MANAGERS_ONLY };
    const { createdAt, expiresAt } = asked.planned.plan;
    expect((+expiresAt - +createdAt) / 3_600_000).toBeCloseTo(24, 1);

    expect(
      await approvePlan(modules.db, { workspace, user, planId }),
    ).toMatchObject(refused);
    expect(
      await decidePlans(modules.db, {
        workspace,
        user,
        planIds: [planId],
        decision: "approve",
      }),
    ).toMatchObject(refused);

    const admin = { id: people.admin };
    expect(
      await approvePlan(modules.db, { workspace, user: admin, planId }),
    ).toMatchObject({ ok: true });
    expect(
      await executePlan(modules.db, { workspace, actor, planId }, engineDeps()),
    ).toMatchObject(refused);
    expect(
      await executePlan(
        modules.db,
        {
          workspace,
          actor: { type: "user", userId: admin.id },
          planId,
        },
        engineDeps(),
      ),
    ).toMatchObject({ ok: true });
  });

  it("lets members take back their own plans only", async () => {
    const own = await plan("member", "server.delete", DELETES);
    const other = await plan("admin", "server.delete", DELETES);
    if (!own.planned.ok || !other.planned.ok) throw new Error("No plan.");
    const { workspace, user } = own;
    const { rejectPlan } = modules.service;
    expect(
      await rejectPlan(modules.db, {
        workspace,
        user,
        planId: other.planned.plan.id,
      }),
    ).toMatchObject({ ok: false, message: MANAGERS_ONLY });
    expect(
      await rejectPlan(modules.db, {
        workspace,
        user,
        planId: own.planned.plan.id,
      }),
    ).toMatchObject({ ok: true });
  });

  it("lets only owners and admins finish a git connection", async () => {
    const { completeGithubInstall, createConnectState } =
      await import("~/features/apps/server/git-connect");
    const secret = "test-secret";
    const loaded = {
      git: { github: {} },
      now: () => new Date(),
    } as unknown as LoadedAppDeps;
    const finishAs = async (userId: string) => {
      const state = createConnectState(
        { workspaceId, userId, provider: "github", now: new Date() },
        secret,
      );
      const result = await completeGithubInstall(
        modules.db,
        { installationId: null, state, code: null, userId, secret },
        loaded,
      );
      return result.ok ? "connected" : result.reason;
    };
    expect(await finishAs(people.member)).toBe(MANAGERS_ONLY);
    expect(await finishAs(people.admin)).toBe("GitHub sent no installation.");
  });

  it("refuses every other mutation to members in the API", async () => {
    const asMember = callAs("member");
    const asAdmin = callAs("admin");
    const forManagers = [
      ...MANAGER_MUTATIONS,
      ...PLAN_FEATURES.map((name) => `${name}.confirm`),
    ];
    for (const path of forManagers) {
      expect.soft(await asMember(path), path).toBe(MANAGERS_ONLY);
    }
    const withoutInput = [
      "billing.startCardSetup",
      "billing.refreshCard",
      "billing.addTestCard",
    ];
    for (const path of forManagers) {
      if (withoutInput.includes(path)) continue;
      expect.soft(await asAdmin(path), path).toContain("invalid_type");
    }
    for (const path of [
      "operations.approve",
      "operations.plan",
      "apps.plan",
      "servers.refresh",
    ]) {
      expect.soft(await asMember(path), path).toContain("invalid_");
    }
    for (const path of OPERATOR_MUTATIONS) {
      expect.soft(await asAdmin(path), path).toBe("NOT_FOUND");
    }
  });
});
