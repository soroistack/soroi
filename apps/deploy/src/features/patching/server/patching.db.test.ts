import type { HostFacts } from "~/features/apps/host-protocol";
import type { GitProviders } from "~/features/apps/server/git-providers";
import type { ReleaseLine as EndOfLifeLine } from "~/providers/endoflife/client";
import { beforeAll, describe, expect, it } from "vitest";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import { createEncryption } from "~/platform/encryption";

const databaseUrl = process.env.TEST_DATABASE_URL;
const box = createEncryption([`v1:${Buffer.alloc(32, 7).toString("base64")}`]);
const NOW = new Date("2026-11-25T10:00:00Z");

// A fake endoflife.date: Node 22 and Postgres 17 each have a newer patch.
const LINES: Record<string, EndOfLifeLine[]> = {
  nodejs: [
    {
      name: "22",
      lts: true,
      eol: false,
      eolFrom: null,
      latest: "22.21.1",
      latestDate: "2026-11-11",
    },
  ],
  postgresql: [
    {
      name: "17",
      lts: false,
      eol: false,
      eolFrom: null,
      latest: "17.7",
      latestDate: "2026-11-13",
    },
  ],
};
const releaseLines = (product: string) =>
  product === "bun"
    ? Promise.reject(new Error("endoflife.date is down"))
    : Promise.resolve(LINES[product] ?? []);

function facts(overrides: Partial<HostFacts> = {}): HostFacts {
  return {
    osId: "ubuntu",
    osVersion: "24.04",
    kernel: "6.8.0-48-generic",
    pendingSecurityUpdates: 0,
    rebootRequired: true,
    rebootPackages: ["linux-image-6.8.0-49-generic"],
    packages: { openssl: "3.0.13-0ubuntu3.5" },
    upgrades: [
      {
        at: "2026-11-24T06:12:34.000Z",
        packages: [
          {
            name: "libssl3t64",
            from: "3.0.13-0ubuntu3.4",
            to: "3.0.13-0ubuntu3.5",
          },
        ],
      },
    ],
    readAt: NOW.toISOString(),
    ...overrides,
  };
}

describe.skipIf(!databaseUrl)("patching (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  let m: Awaited<ReturnType<typeof load>> | null = null;

  async function load() {
    const service = await import("~/features/patching/server/service");
    const { createPatchOperations } =
      await import("~/features/patching/server/operations");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { PatchEvent } = await import("~/features/patching/server/schema");
    const { App, AppServer, Deployment } =
      await import("~/features/apps/server/schema");
    const { AppPostgres, AppDatabase } =
      await import("~/features/app-databases/server/schema");
    const { AgentCommand } = await import("~/features/databases/server/schema");
    const ops = createPatchOperations({
      ...t.get().cloudDeps,
      git: () => Promise.resolve({} as GitProviders),
      secretBox: () => Promise.resolve(box),
      baseUrl: () => Promise.resolve("http://localhost:3000"),
      now: () => NOW,
    });
    return {
      ...service,
      registry: createRegistry(Object.values(ops)),
      PatchEvent,
      App,
      AppServer,
      Deployment,
      AppPostgres,
      AppDatabase,
      AgentCommand,
    };
  }

  function get() {
    if (!m) throw new Error("Not loaded.");
    return m;
  }

  beforeAll(async () => {
    m = await load();
  });

  // A member with one app server, a Railpack app on Node 22.12.0 and a shared Postgres 17.6.
  async function seed(requested = "22") {
    const { db } = t.get();
    const { App, AppServer, Deployment, AppPostgres, AppDatabase } = get();
    const member = await t.createMember();
    const resource = await t.createServer(member, "apps-1");
    const [server] = await db
      .insert(AppServer)
      .values({
        workspaceId: member.workspace.id,
        serverResourceId: resource.id,
        status: "ready",
        latestMetrics: {
          cpuPercent: 1,
          memoryUsedBytes: 1,
          memoryTotalBytes: 2,
          diskUsedBytes: 1,
          diskTotalBytes: 2,
          apps: [],
          host: facts(),
        },
      })
      .returning();
    if (!server) throw new Error("No app server.");
    const [app] = await db
      .insert(App)
      .values({
        workspaceId: member.workspace.id,
        name: "shop",
        slug: "shop",
        appServerId: server.id,
        serverResourceId: resource.id,
        sourceMode: "git",
        repoFullName: "acme/shop",
        repoCloneUrl: "https://github.com/acme/shop.git",
        status: "live",
        port: 3000,
        memoryMb: 256,
        cpus: 0.5,
        healthCheckPath: "/",
        build: {
          mode: "auto",
          dockerfilePath: "Dockerfile",
          rootDirectory: ".",
        },
      })
      .returning();
    if (!app) throw new Error("No app.");
    const [live] = await db
      .insert(Deployment)
      .values({
        appId: app.id,
        workspaceId: member.workspace.id,
        number: 1,
        trigger: "push",
        sourceKind: "git",
        branch: "main",
        commitSha: "a".repeat(40),
        status: "live",
        buildKind: "railpack",
        runtimes: [
          {
            tool: "node",
            version: "22.12.0",
            source: "railpack default",
            requested,
          },
        ],
      })
      .returning();
    if (!live) throw new Error("No deployment.");
    await db
      .update(App)
      .set({ currentDeploymentId: live.id })
      .where(t.get().drizzle.eq(App.id, app.id));
    const [pg] = await db
      .insert(AppPostgres)
      .values({
        workspaceId: member.workspace.id,
        appServerId: server.id,
        serverResourceId: resource.id,
        version: "17",
        memoryMb: 256,
        status: "ready",
        serverVersion: "17.6 (Debian 17.6-1.pgdg120+1)",
        encryptedBackupCipherPass: box.encrypt("cipher-pass-0123456789"),
        backupRepoPath: "/postgres",
        backupRetentionDays: 14,
      })
      .returning();
    if (!pg) throw new Error("No Postgres.");
    await db.insert(AppDatabase).values({
      workspaceId: member.workspace.id,
      instanceId: pg.id,
      appId: app.id,
      kind: "app",
      name: "shop",
      role: "shop",
      status: "ready",
    });
    return { member, resource, server, app, live, pg };
  }

  function eventsOf(workspaceId: string) {
    const { db, drizzle } = t.get();
    const { PatchEvent } = get();
    return db
      .select()
      .from(PatchEvent)
      .where(drizzle.eq(PatchEvent.workspaceId, workspaceId));
  }

  function auditTypes(workspaceId: string) {
    const { db, drizzle, AuditEvent } = t.get();
    return db
      .select({ type: AuditEvent.type })
      .from(AuditEvent)
      .where(drizzle.eq(AuditEvent.workspaceId, workspaceId))
      .then((rows) => rows.map((row) => row.type));
  }

  it("records unattended-upgrades runs once and rebuilds a Railpack app once per patch", async () => {
    const { db, drizzle } = t.get();
    const { runPatchCheck, getPatchOverview, Deployment } = get();
    const { member, app } = await seed();

    await runPatchCheck(db, { now: NOW, box, releaseLines });
    await runPatchCheck(db, { now: NOW, box, releaseLines });

    const events = await eventsOf(member.workspace.id);
    expect(events.filter((e) => e.kind === "os")).toHaveLength(1);
    const runtime = events.filter((e) => e.kind === "runtime");
    expect(runtime).toMatchObject([
      { status: "running", target: "node@22.21.1", appId: app.id },
    ]);
    const patches = await db
      .select()
      .from(Deployment)
      .where(
        drizzle.and(
          drizzle.eq(Deployment.appId, app.id),
          drizzle.eq(Deployment.trigger, "patch"),
        ),
      );
    expect(patches).toHaveLength(1);
    expect(patches[0]?.commitSha).toBe("a".repeat(40));

    // The patch build goes live: the next check marks it applied.
    await db
      .update(Deployment)
      .set({ status: "live", finishedAt: NOW })
      .where(drizzle.eq(Deployment.id, patches[0]?.id ?? ""));
    await runPatchCheck(db, { now: NOW, box, releaseLines });
    const settled = await eventsOf(member.workspace.id);
    expect(settled.find((e) => e.kind === "runtime")?.status).toBe("applied");
    expect(
      (await auditTypes(member.workspace.id)).filter(
        (type) => type === "patch.applied",
      ),
    ).toHaveLength(2);

    const overview = await getPatchOverview(db, member.workspace.id, NOW);
    expect(overview.appliedThisWeek).toBe(2);
    expect(overview.ready.map((row) => row.action?.type).sort()).toEqual([
      "postgres",
      "reboot",
    ]);
  });

  it("leaves an app that pins its Node version alone", async () => {
    const { db } = t.get();
    const { runPatchCheck } = get();
    const { member } = await seed("22.12.0");
    await runPatchCheck(db, { now: NOW, box, releaseLines });
    const events = await eventsOf(member.workspace.id);
    expect(events.filter((e) => e.kind === "runtime")).toHaveLength(0);
  });

  it("updates Postgres only after a confirm, and marks it applied once the new version shows", async () => {
    const { db, drizzle, operations } = t.get();
    const { registry, runPatchCheck, AgentCommand, AppPostgres } = get();
    const { member, server, pg } = await seed();
    await runPatchCheck(db, { now: NOW, box, releaseLines });

    const planned = await operations.runOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "patch.postgres",
        input: { instanceId: pg.id },
      },
      { ...t.get().deps, registry },
    );
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.decision.outcome).toBe("confirm");
    expect(planned.plan.effects.join("\n")).toContain(
      "About 10 s without a database for 1 app: shop",
    );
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
      { ...t.get().deps, registry },
    );
    if (!executed.ok) throw new Error(executed.message);

    const [command] = await db
      .select()
      .from(AgentCommand)
      .where(
        drizzle.and(
          drizzle.eq(AgentCommand.appServerId, server.id),
          drizzle.eq(AgentCommand.type, "ensurePostgres"),
        ),
      );
    expect(command?.planId).toBe(planned.plan.id);
    expect(command?.payload.refreshImage).toBe(true);
    expect(
      (await eventsOf(member.workspace.id)).find((e) => e.kind === "postgres"),
    ).toMatchObject({ status: "running", mode: "confirmed", target: "17.7" });

    await db
      .update(AppPostgres)
      .set({ serverVersion: "17.7 (Debian 17.7-1.pgdg120+1)" })
      .where(drizzle.eq(AppPostgres.id, pg.id));
    await runPatchCheck(db, { now: NOW, box, releaseLines });
    expect(
      (await eventsOf(member.workspace.id)).find((e) => e.kind === "postgres")
        ?.status,
    ).toBe("applied");

    // Now on the newest minor: nothing to confirm.
    await expect(
      operations.runOperation(
        db,
        {
          workspace: member.workspace,
          actor: member.actor,
          operation: "patch.postgres",
          input: { instanceId: pg.id },
        },
        { ...t.get().deps, registry },
      ),
    ).rejects.toThrow("already runs 17.7");
  });

  it("restarts a server only when it needs it, and keeps other workspaces out", async () => {
    const { db, operations } = t.get();
    const { registry } = get();
    const { member, resource } = await seed();
    const other = await t.createMember();
    const deps = { ...t.get().deps, registry };

    await expect(
      operations.runOperation(
        db,
        {
          workspace: other.workspace,
          actor: other.actor,
          operation: "patch.reboot",
          input: { serverId: resource.id },
        },
        deps,
      ),
    ).rejects.toThrow("Server not found.");

    const planned = await operations.runOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "patch.reboot",
        input: { serverId: resource.id },
      },
      deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.plan.destructive).toBe(true);
    expect(planned.plan.effects.join("\n")).toContain(
      "restarts by itself at 04:00",
    );
  });
});
