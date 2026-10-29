import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { Guards } from "~/features/operations/server/guards";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, vi } from "vitest";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

// For database tests of networks, firewalls and IPs: one Orbit project backed by a fake Hetzner,
// the three features' operations, and members with their own workspaces. Call it inside describe().
export function useNetworkingTestWorkspace(databaseUrl: string | undefined) {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const fakes = new Map<string, FakeHetzner>();
  const clock = createManualClock();
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  const state = {
    projectId: "",
    // Actions finish at once, so waitForAction never sleeps on the manual clock.
    fake: createFakeHetzner({ seed: false, clock, actionDurationMs: 0 }),
  };
  let modules: Awaited<ReturnType<typeof load>> | null = null;

  async function load() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createNetworkOperations } =
      await import("~/features/networks/server/operations");
    const { createFirewallOperations } =
      await import("~/features/firewalls/server/operations");
    const { createIpOperations } =
      await import("~/features/ips/server/operations");
    const cloud = await import("~/features/cloud-resources/server/service");
    const billing = await import("~/features/billing/server/service");
    const { createPricingCache } =
      await import("~/features/billing/server/pricing-cache");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { UsageInterval } = await import("~/features/billing/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const { createHetznerProvider } =
      await import("~/providers/hetzner/capabilities");
    const { createHetznerClient } = await import("~/providers/hetzner/client");
    const drizzle = await import("drizzle-orm");

    const provider = createHetznerProvider(
      createHetznerClient({ token: "test-token", fetch: state.fake.fetch }),
    );
    const pricing = createPricingCache({
      fetchPricing: () => provider.getPricing(),
      now: () => clock.now(),
    });
    const deps = { providers: fakeProjectProviders(fakes), clock, pricing };
    const network = createNetworkOperations(deps);
    const firewall = createFirewallOperations(deps);
    const ip = createIpOperations(deps);
    const all = [
      ...Object.values(network),
      ...Object.values(firewall),
      ...Object.values(ip),
    ];
    return {
      db,
      pool,
      operations,
      cloud,
      billing,
      pricing,
      provider,
      CloudResource,
      UsageInterval,
      HetznerProject,
      Workspace,
      workspaces,
      user,
      drizzle,
      ops: { network, firewall, ip },
      deps: {
        registry: createRegistry(all),
        guards: {
          // The real quota check, so IPv4 plans count against the starter quota.
          checkQuota: (ctx, draft) =>
            billing.checkPlanQuota(ctx.db, ctx.workspace.id, draft.quota),
          checkSpendCap: () => Promise.resolve({ ok: true as const }),
        } satisfies Guards,
      },
    };
  }

  function get() {
    if (!modules)
      throw new Error("The networking test workspace is not ready.");
    return modules;
  }

  async function createMember() {
    const { db, user, Workspace, workspaces, drizzle } = get();
    const id = randomUUID();
    await db
      .insert(user)
      .values({ id, name: "Network tester", email: `${id}@example.test` });
    userIds.push(id);
    const created = await workspaces.createPersonalWorkspace(db, {
      id,
      name: "Network tester",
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

  // A server in the fake, recorded as the member's own. The servers feature does this in real use.
  async function createServer(
    member: Member,
    name: string,
    options: { location?: string; off?: boolean } = {},
  ) {
    const { db, cloud, provider } = get();
    const location = options.location ?? "fsn1";
    const created = await provider.createServer({
      name: cloud.toHetznerName(member.workspace.id, name),
      serverType: location === "ash" ? "ccx13" : "cx23",
      image: "ubuntu-24.04",
      location,
      labels: cloud.workspaceLabels(member.workspace.id),
      startAfterCreate: !options.off,
    });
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
    if (planned.decision.outcome !== "confirm")
      return { planned, executed: null };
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
      throw new Error(`${operation} did not execute.`, {
        cause: executed ?? planned,
      });
    }
    return {
      plan: executed.plan,
      result: executed.result,
      decision: planned.decision,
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
    if (userIds.length > 0)
      await db.delete(user).where(drizzle.inArray(user.id, userIds));
    await db
      .delete(HetznerProject)
      .where(drizzle.like(HetznerProject.name, `${prefix}%`));
    await pool.end();
    vi.unstubAllEnvs();
  });

  return { state, get, createMember, createServer, run, runOk };
}
