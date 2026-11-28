import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { Guards } from "~/features/operations/server/guards";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, vi } from "vitest";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

// For database tests of DNS, load balancers, certificates and Storage Boxes: one Dokkr project
// backed by a fake Hetzner, these features' operations, and members with their own workspaces.
export function useEdgeTestWorkspace(databaseUrl: string | undefined) {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const fakes = new Map<string, FakeHetzner>();
  const clock = createManualClock();
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  const state = {
    projectId: "",
    // Actions finish at once, so waits never sleep on the manual clock.
    fake: createFakeHetzner({ seed: false, clock, actionDurationMs: 0 }),
  };
  let modules: Awaited<ReturnType<typeof load>> | null = null;

  async function load() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createDnsOperations } =
      await import("~/features/dns/server/operations");
    const { createLoadBalancerOperations } =
      await import("~/features/load-balancers/server/operations");
    const { createCertificateOperations } =
      await import("~/features/certificates/server/operations");
    const { createStorageBoxOperations } =
      await import("~/features/storage-boxes/server/operations");
    const cloud = await import("~/features/cloud-resources/server/service");
    const billing = await import("~/features/billing/server/service");
    const { createPricingCache } =
      await import("~/features/billing/server/pricing-cache");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { UsageInterval } = await import("~/features/billing/server/schema");
    const { OperationPlan } =
      await import("~/features/operations/server/schema");
    const { AuditEvent } = await import("~/features/audit/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const { createHetznerProvider, createHetznerStorageBoxProvider } =
      await import("~/providers/hetzner/capabilities");
    const { createHetznerClient, createStorageBoxClient } =
      await import("~/providers/hetzner/client");
    const drizzle = await import("drizzle-orm");

    const options = { token: "test-token", fetch: state.fake.fetch };
    const provider = createHetznerProvider(createHetznerClient(options));
    const boxes = createHetznerStorageBoxProvider(
      createStorageBoxClient(options),
    );
    const pricing = createPricingCache({
      fetchPricing: () => provider.getPricing(),
      now: () => clock.now(),
    });
    const storageBoxTypes = createPricingCache({
      fetchPricing: () => boxes.listStorageBoxTypes(),
      now: () => clock.now(),
    });
    const deps = {
      providers: fakeProjectProviders(fakes),
      clock,
      pricing,
      storageBoxTypes,
    };
    const ops = {
      dns: createDnsOperations(deps),
      loadBalancer: createLoadBalancerOperations(deps),
      certificate: createCertificateOperations(deps),
      storageBox: createStorageBoxOperations(deps),
    };
    return {
      db,
      pool,
      operations,
      cloud,
      billing,
      pricing,
      storageBoxTypes,
      provider,
      boxes,
      CloudResource,
      UsageInterval,
      OperationPlan,
      AuditEvent,
      HetznerProject,
      Workspace,
      workspaces,
      user,
      drizzle,
      ops,
      // The provider deps the operations use, for service calls in tests.
      cloudDeps: deps,
      deps: {
        registry: createRegistry([
          ...Object.values(ops.dns),
          ...Object.values(ops.loadBalancer),
          ...Object.values(ops.certificate),
          ...Object.values(ops.storageBox),
        ]),
        guards: {
          // The real quota check, so load balancers count against the starter quota.
          checkQuota: (ctx, draft) =>
            billing.checkPlanQuota(ctx.db, ctx.workspace.id, draft.quota),
          checkSpendCap: () => Promise.resolve({ ok: true as const }),
        } satisfies Guards,
      },
    };
  }

  function get() {
    if (!modules) throw new Error("The edge test workspace is not ready.");
    return modules;
  }

  async function createMember() {
    const { db, user, Workspace, workspaces, drizzle } = get();
    const id = randomUUID();
    await db
      .insert(user)
      .values({ id, name: "Edge tester", email: `${id}@example.test` });
    userIds.push(id);
    const created = await workspaces.createPersonalWorkspace(db, {
      id,
      name: "Edge tester",
    });
    workspaceIds.push(created.id);
    const [workspace] = await db
      .update(Workspace)
      .set({ hetznerProjectId: state.projectId })
      .where(drizzle.eq(Workspace.id, created.id))
      .returning();
    if (!workspace) throw new Error("No workspace row.");
    const actor: Actor = { type: "user", userId: id };
    return { workspace, actor, user: { id } };
  }

  type Member = Awaited<ReturnType<typeof createMember>>;

  // A running server in the fake, recorded as the member's own. The servers feature does this in real use.
  async function createServer(member: Member, name: string) {
    const { db, cloud, provider } = get();
    const created = await provider.createServer({
      name: cloud.toHetznerName(member.workspace.id, name),
      serverType: "cx23",
      image: "ubuntu-24.04",
      location: "fsn1",
      labels: cloud.workspaceLabels(member.workspace.id),
    });
    await clock.runUntil(provider.waitForAction(created.action.id, { clock }));
    const server = await provider.getServer(created.server.id);
    if (!server) throw new Error("No fake server.");
    return cloud.recordResource(db, {
      workspaceId: member.workspace.id,
      projectId: state.projectId,
      kind: "server",
      data: server,
      name,
    });
  }

  // Plans and runs an operation as the member. Plans that need a person are approved first.
  async function run(member: Member, operation: string, input: unknown) {
    const { db, operations, deps } = get();
    const planned = await operations.runOperation(
      db,
      { workspace: member.workspace, actor: member.actor, operation, input },
      deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    if ("execution" in planned) return { planned, executed: planned.execution };
    if (planned.decision.outcome !== "confirm") {
      return { planned, executed: null };
    }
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
    return { planned, executed };
  }

  // Like run(), but throws unless the plan executed.
  async function runOk(member: Member, operation: string, input: unknown) {
    const { planned, executed } = await run(member, operation, input);
    if (!executed?.ok) {
      throw new Error(
        `${operation} did not execute: ${executed?.message ?? planned.decision.outcome}`,
        { cause: executed ?? planned },
      );
    }
    return {
      plan: executed.plan,
      result: executed.result,
      decision: planned.decision,
    };
  }

  async function usageOf(workspaceId: string) {
    const { db, UsageInterval, drizzle } = get();
    return db
      .select()
      .from(UsageInterval)
      .where(drizzle.eq(UsageInterval.workspaceId, workspaceId))
      .orderBy(UsageInterval.startedAt);
  }

  // Every plan input, plan result and audit event of a workspace as one text, to search for secrets.
  async function storedText(workspaceId: string) {
    const { db, OperationPlan, AuditEvent, drizzle } = get();
    const plans = await db
      .select({ input: OperationPlan.input, result: OperationPlan.result })
      .from(OperationPlan)
      .where(drizzle.eq(OperationPlan.workspaceId, workspaceId));
    const events = await db
      .select({ changes: AuditEvent.changes, details: AuditEvent.details })
      .from(AuditEvent)
      .where(drizzle.eq(AuditEvent.workspaceId, workspaceId));
    return JSON.stringify({ plans, events });
  }

  function mcpContext(member: Member) {
    return {
      db: get().db,
      workspace: member.workspace,
      actor: {
        type: "mcp" as const,
        userId: member.user.id,
        tokenId: "grant",
        scope: "read" as const,
        spendCapCents: 0,
      },
      baseUrl: "http://localhost:3000",
      operations: get().deps,
    };
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    // A locked backup bucket, so shared databases may be created. Nothing is uploaded in tests.
    vi.stubEnv("OFFSITE_S3_ENDPOINT", "https://fsn1.your-objectstorage.com");
    vi.stubEnv("OFFSITE_S3_REGION", "fsn1");
    vi.stubEnv("OFFSITE_S3_BUCKET", "dokkr-test-backups");
    vi.stubEnv("OFFSITE_S3_ACCESS_KEY", "test-access-key");
    vi.stubEnv("OFFSITE_S3_SECRET_KEY", "test-secret-key");
    vi.stubEnv("OFFSITE_BACKUP_PASSPHRASE", "test-passphrase-0123456789abcdef");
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
    state.projectId = project.id;
    fakes.set(project.id, state.fake);
  });

  afterAll(async () => {
    const {
      db,
      drizzle,
      pool,
      CloudResource,
      Workspace,
      HetznerProject,
      user,
    } = get();
    await db
      .delete(CloudResource)
      .where(drizzle.eq(CloudResource.hetznerProjectId, state.projectId));
    if (workspaceIds.length > 0) {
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

  return {
    state,
    clock,
    get,
    createMember,
    createServer,
    run,
    runOk,
    usageOf,
    storedText,
    mcpContext,
  };
}
