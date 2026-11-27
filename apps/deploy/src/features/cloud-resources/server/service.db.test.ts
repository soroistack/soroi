import { randomUUID } from "node:crypto";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("cloud resources (database)", () => {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const fakes = new Map<string, FakeHetzner>();
  const deps = { providers: fakeProjectProviders(fakes) };
  const workspaceIds: string[] = [];
  let modules: Awaited<ReturnType<typeof loadModules>>;
  let projectId = "";

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const service = await import("~/features/cloud-resources/server/service");
    const job =
      await import("~/features/cloud-resources/server/mirror-sync-job");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const drizzle = await import("drizzle-orm");
    return {
      db,
      pool,
      service,
      job,
      CloudResource,
      HetznerProject,
      Workspace,
      drizzle,
    };
  }

  async function createWorkspace(placedIn: string | null) {
    const [row] = await modules.db
      .insert(modules.Workspace)
      .values({ name: `${prefix} workspace`, hetznerProjectId: placedIn })
      .returning();
    if (!row) throw new Error("No workspace row.");
    workspaceIds.push(row.id);
    return row;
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
    fakes.set(
      projectId,
      createFakeHetzner({ seed: false, clock: createManualClock() }),
    );
  });

  afterAll(async () => {
    const { db, drizzle, CloudResource, Workspace, HetznerProject, pool } =
      modules;
    await db
      .delete(CloudResource)
      .where(drizzle.eq(CloudResource.hetznerProjectId, projectId));
    if (workspaceIds.length > 0) {
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    }
    await db
      .delete(HetznerProject)
      .where(drizzle.like(HetznerProject.name, `${prefix}%`));
    await pool.end();
    vi.unstubAllEnvs();
  });

  function sshKeyData(id: number, name: string, labels = {}) {
    return {
      id,
      name,
      fingerprint: `aa:bb:${id}`,
      publicKey: `ssh-ed25519 AAAA${id}`,
      labels,
      createdAt: "2026-10-29T12:00:00.000Z",
    };
  }

  it("never returns another workspace's resource", async () => {
    const { db, service } = modules;
    const owner = await createWorkspace(projectId);
    const other = await createWorkspace(projectId);
    const row = await service.recordResource(db, {
      workspaceId: owner.id,
      projectId,
      kind: "ssh_key",
      data: sshKeyData(9001, service.toHetznerName(owner.id, "laptop")),
    });
    expect(row.name).toBe("laptop");
    expect(row.hetznerName).toBe(`${service.workspaceTag(owner.id)}-laptop`);

    expect(
      (await service.getResource(db, owner.id, "ssh_key", row.id))?.id,
    ).toBe(row.id);
    expect(await service.getResource(db, other.id, "ssh_key", row.id)).toBe(
      null,
    );
    expect(await service.getResource(db, owner.id, "server", row.id)).toBe(
      null,
    );
    expect(await service.getResource(db, owner.id, "ssh_key", "nope")).toBe(
      null,
    );
    expect(await service.listResources(db, other.id, "ssh_key")).toEqual([]);
    expect(
      await service.findResourceByHetznerId(db, {
        workspaceId: other.id,
        projectId,
        kind: "ssh_key",
        hetznerId: 9001,
      }),
    ).toBe(null);

    await service.markGone(db, row.id);
    expect(await service.getResource(db, owner.id, "ssh_key", row.id)).toBe(
      null,
    );
  });

  it("refuses to record a resource that another workspace owns", async () => {
    const { db, service } = modules;
    const owner = await createWorkspace(projectId);
    const thief = await createWorkspace(projectId);
    const data = sshKeyData(9002, "shared");
    await service.recordResource(db, {
      workspaceId: owner.id,
      projectId,
      kind: "ssh_key",
      data,
    });
    await expect(
      service.recordResource(db, {
        workspaceId: thief.id,
        projectId,
        kind: "ssh_key",
        data,
      }),
    ).rejects.toThrow(/another owner/);
  });

  it("counts live servers per location", async () => {
    const { db, service, CloudResource } = modules;
    const workspace = await createWorkspace(projectId);
    const server = (id: number, location: string) => ({
      workspaceId: workspace.id,
      hetznerProjectId: projectId,
      kind: "server" as const,
      hetznerId: String(id),
      name: `s${id}`,
      hetznerName: `s${id}`,
      data: {},
      location,
    });
    await db
      .insert(CloudResource)
      .values([
        server(7001, "fsn1"),
        server(7002, "fsn1"),
        server(7003, "hel1"),
        { ...server(7004, "fsn1"), goneAt: new Date() },
      ]);
    const counts = await service.countByLocation(db, workspace.id);
    expect(Object.fromEntries(counts)).toEqual({ fsn1: 2, hel1: 1 });
  });

  it("creates the system egress firewall once per project", async () => {
    const { db, service } = modules;
    const fake = fakes.get(projectId);
    if (!fake) throw new Error("No fake.");
    const first = await service.ensureSystemFirewall(db, projectId, deps);
    const second = await service.ensureSystemFirewall(db, projectId, deps);
    expect(second).toEqual(first);
    const firewalls = fake.state.firewalls.filter(
      (firewall) => firewall.name === service.SYSTEM_EGRESS_FIREWALL_NAME,
    );
    expect(firewalls).toHaveLength(1);
    const [firewall] = firewalls;
    expect(firewall?.id).toBe(first.firewallId);
    expect(firewall?.labels).toEqual({
      "dokkr.system": "egress",
      "dokkr.managed": "true",
    });
    expect(firewall?.rules.map((rule) => [rule.protocol, rule.port])).toEqual(
      service
        .systemEgressRules()
        .map((rule) => [rule.protocol, rule.port ?? null]),
    );
    expect(firewall?.rules.every((rule) => rule.direction === "out")).toBe(
      true,
    );
  });

  it("renames the egress firewall and orbit labels from before the rename", async () => {
    const { db, service, CloudResource, drizzle } = modules;
    const fake = fakes.get(projectId);
    if (!fake) throw new Error("No fake.");
    const created = await service.ensureSystemFirewall(db, projectId, deps);
    const raw = fake.state.firewalls.find(
      (item) => item.id === created.firewallId,
    );
    if (!raw) throw new Error("No firewall.");
    raw.name = "orbit-system-egress";
    raw.labels = { "orbit.system": "egress", "orbit.managed": "true" };
    await db
      .update(CloudResource)
      .set({ hetznerName: "orbit-system-egress" })
      .where(drizzle.eq(CloudResource.id, created.resourceId));

    // A server created before the first sync must not get a second firewall.
    const again = await service.ensureSystemFirewall(db, projectId, deps);
    expect(again).toEqual(created);
    expect(raw.name).toBe(service.SYSTEM_EGRESS_FIREWALL_NAME);
    expect(fake.state.firewalls).toHaveLength(1);

    raw.labels = {
      "orbit.system": "egress",
      "orbit.managed": "true",
      team: "ops",
    };
    await db
      .update(CloudResource)
      .set({ syncedAt: new Date(Date.now() - 60_000) })
      .where(drizzle.eq(CloudResource.id, created.resourceId));
    await service.syncProjectMirror(
      db,
      { projectId, placedWorkspaceIds: new Set(), kinds: ["firewall"] },
      deps,
    );
    expect(raw.labels).toEqual({
      "dokkr.system": "egress",
      "dokkr.managed": "true",
      team: "ops",
    });
    const [row] = await db
      .select({
        hetznerName: CloudResource.hetznerName,
        data: CloudResource.data,
      })
      .from(CloudResource)
      .where(drizzle.eq(CloudResource.id, created.resourceId));
    if (!row) throw new Error("No row.");
    expect(row.hetznerName).toBe(service.SYSTEM_EGRESS_FIREWALL_NAME);
    expect((row.data as { labels: Record<string, string> }).labels).toEqual(
      raw.labels,
    );
  });

  it("finds the system firewall again after a lost write", async () => {
    const { db, service, CloudResource, drizzle } = modules;
    const before = await service.ensureSystemFirewall(db, projectId, deps);
    await db
      .delete(CloudResource)
      .where(drizzle.eq(CloudResource.id, before.resourceId));
    const after = await service.ensureSystemFirewall(db, projectId, deps);
    expect(after.firewallId).toBe(before.firewallId);
  });

  it("syncs the mirror: adopts labelled resources and marks vanished ones gone", async () => {
    const { db, service, job, CloudResource, drizzle } = modules;
    const fake = fakes.get(projectId);
    if (!fake) throw new Error("No fake.");
    const placed = await createWorkspace(projectId);
    const elsewhere = await createWorkspace(null);
    const created = "2026-10-29T12:00:00.000Z";
    const sshKey = (
      id: number,
      name: string,
      labels: Record<string, string>,
    ) => ({
      id,
      name,
      fingerprint: `ff:${id}`,
      public_key: `ssh-ed25519 AAAA${id}`,
      labels,
      created,
    });
    fake.state.sshKeys.push(
      sshKey(
        8001,
        service.toHetznerName(placed.id, "recovered"),
        service.workspaceLabels(placed.id),
      ),
      sshKey(8002, "foreign", service.workspaceLabels(elsewhere.id)),
      sshKey(8003, "unlabelled", {}),
    );
    const gone = await service.recordResource(db, {
      workspaceId: placed.id,
      projectId,
      kind: "ssh_key",
      data: sshKeyData(8004, "deleted-in-console"),
    });
    await db
      .update(CloudResource)
      .set({ syncedAt: new Date(Date.now() - 60_000) })
      .where(drizzle.eq(CloudResource.id, gone.id));

    const results = await job.syncAllProjects(db, deps);
    const summary = results.get(projectId);
    if (!summary || summary instanceof Error) {
      throw new Error("The project did not sync.", { cause: summary });
    }
    expect(summary.failedKinds).toEqual([]);

    const keys = await service.listResources(db, placed.id, "ssh_key");
    expect(keys.map((key) => [key.hetznerId, key.name])).toEqual([
      ["8001", "recovered"],
    ]);
    expect(keys[0]?.data.fingerprint).toBe("ff:8001");
    expect(await service.listResources(db, elsewhere.id, "ssh_key")).toEqual(
      [],
    );
    const ignored = await db
      .select({ id: CloudResource.id })
      .from(CloudResource)
      .where(
        drizzle.and(
          drizzle.eq(CloudResource.hetznerProjectId, projectId),
          drizzle.inArray(CloudResource.hetznerId, ["8002", "8003"]),
        ),
      );
    expect(ignored).toEqual([]);
    const [goneRow] = await db
      .select({ goneAt: CloudResource.goneAt })
      .from(CloudResource)
      .where(drizzle.eq(CloudResource.id, gone.id));
    expect(goneRow?.goneAt).toBeInstanceOf(Date);

    // A second run changes nothing and keeps the request count at one list per kind.
    const requestsBefore = fake.requests.length;
    const again = await service.syncProjectMirror(
      db,
      { projectId, placedWorkspaceIds: new Set([placed.id]) },
      deps,
    );
    expect(again).toMatchObject({ updated: 0, adopted: 0, gone: 0 });
    expect(fake.requests.length - requestsBefore).toBe(13);
  });

  it("stops billing for a resource deleted outside Dokkr", async () => {
    const { db, service, CloudResource, drizzle } = modules;
    const billing = await import("~/features/billing/server/service");
    const { UsageInterval } = await import("~/features/billing/server/schema");
    const placed = await createWorkspace(projectId);
    const row = await service.recordResource(db, {
      workspaceId: placed.id,
      projectId,
      kind: "ssh_key",
      data: sshKeyData(8201, "billed-then-deleted"),
    });
    await db
      .update(CloudResource)
      .set({ syncedAt: new Date(Date.now() - 60_000) })
      .where(drizzle.eq(CloudResource.id, row.id));
    const resourceRef = `${projectId}:ssh_key:8201`;
    await billing.openUsage(db, {
      workspaceId: placed.id,
      resourceRef,
      line: {
        kind: "volume",
        label: "Test line",
        quantity: 1,
        monthlyCents: 100,
        hourlyMillicents: 14,
      },
      at: new Date(Date.now() - 3_600_000),
    });

    await service.syncProjectMirror(
      db,
      { projectId, placedWorkspaceIds: new Set([placed.id]) },
      deps,
    );

    const intervals = await db
      .select({ endedAt: UsageInterval.endedAt })
      .from(UsageInterval)
      .where(drizzle.eq(UsageInterval.resourceRef, resourceRef));
    expect(intervals).toHaveLength(1);
    expect(intervals[0]?.endedAt).toBeInstanceOf(Date);
    await db
      .delete(UsageInterval)
      .where(drizzle.eq(UsageInterval.workspaceId, placed.id));
  });

  it("updates mirrored data when Hetzner changes a resource", async () => {
    const { db, service, CloudResource, drizzle } = modules;
    const fake = fakes.get(projectId);
    if (!fake) throw new Error("No fake.");
    const workspace = await createWorkspace(projectId);
    const key = await service.recordResource(db, {
      workspaceId: workspace.id,
      projectId,
      kind: "ssh_key",
      data: sshKeyData(8101, service.toHetznerName(workspace.id, "old")),
    });
    fake.state.sshKeys.push({
      id: 8101,
      name: service.toHetznerName(workspace.id, "renamed"),
      fingerprint: "aa:bb:8101",
      public_key: "ssh-ed25519 AAAA8101",
      labels: {},
      created: "2026-10-29T12:00:00.000Z",
    });
    // The sync skips rows written after its list started, so this row must look older.
    await db
      .update(CloudResource)
      .set({ syncedAt: new Date(Date.now() - 60_000) })
      .where(drizzle.eq(CloudResource.id, key.id));
    await service.syncProjectMirror(
      db,
      {
        projectId,
        placedWorkspaceIds: new Set([workspace.id]),
        kinds: ["ssh_key"],
      },
      deps,
    );
    const fresh = await service.getResource(
      db,
      workspace.id,
      "ssh_key",
      key.id,
    );
    expect(fresh?.name).toBe("renamed");
  });
});
