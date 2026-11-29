import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("workspace:enable (database)", () => {
  let modules: Awaited<ReturnType<typeof loadModules>>;
  const userIds: string[] = [];
  const workspaceIds: string[] = [];

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const enable = await import("~/features/workspaces/server/enable-deploy");
    const service = await import("~/features/workspaces/server/service");
    const { WorkspaceQuotaOverride } =
      await import("~/features/billing/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const drizzle = await import("drizzle-orm");
    return {
      db,
      pool,
      enable,
      service,
      WorkspaceQuotaOverride,
      Workspace,
      drizzle,
    };
  }

  async function person(name: string) {
    const created = await identityPeople.createTestPerson({ name });
    userIds.push(created.id);
    return created;
  }

  async function soroiWorkspace(
    owner: { id: string; name: string },
    name: string,
  ) {
    const workspace = await identityPeople.createSoroiWorkspace(owner, name);
    workspaceIds.push(workspace.id);
    return workspace;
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
  });

  afterAll(async () => {
    const { db, Workspace, drizzle, pool } = modules;
    if (workspaceIds.length > 0) {
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    }
    await identityPeople.deleteTestIdentity({ userIds, workspaceIds });
    await identityPeople.closeTestIdentity();
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("enables the only workspace an owner has, with the same id and the owner quota", async () => {
    const owner = await person("Mari");
    const acme = await soroiWorkspace(owner, `Acme ${randomUUID()}`);

    const first = await modules.enable.enableDeploy(modules.db, owner.email);
    expect(first).toMatchObject({ ok: true, created: true });
    const row = await modules.service.getWorkspaceRow(modules.db, acme.id);
    expect(row).toMatchObject({
      id: acme.id,
      name: acme.name,
      status: "active",
    });
    const { WorkspaceQuotaOverride, drizzle } = modules;
    const [quota] = await modules.db
      .select()
      .from(WorkspaceQuotaOverride)
      .where(drizzle.eq(WorkspaceQuotaOverride.workspaceId, acme.id));
    expect(quota).toMatchObject(modules.enable.OWNER_QUOTA);

    const again = await modules.enable.enableDeploy(modules.db, acme.id);
    expect(again).toMatchObject({ ok: true, created: false });
  });

  it("asks which workspace when the owner has several, and finds one by name", async () => {
    const owner = await person("Jaan");
    const first = await soroiWorkspace(owner, `First ${randomUUID()}`);
    const second = await soroiWorkspace(owner, `Second ${randomUUID()}`);

    const ambiguous = await modules.enable.enableDeploy(
      modules.db,
      owner.email,
    );
    expect(ambiguous).toMatchObject({ ok: false, reason: "ambiguous" });
    if (ambiguous.ok || ambiguous.reason !== "ambiguous")
      throw new Error("Expected a choice.");
    expect(ambiguous.choices.map((choice) => choice.id).sort()).toEqual(
      [first.id, second.id].sort(),
    );

    expect(
      await modules.enable.enableDeploy(modules.db, second.name),
    ).toMatchObject({
      ok: true,
      workspace: { id: second.id },
    });
    expect(
      await modules.service.getWorkspaceRow(modules.db, first.id),
    ).toBeNull();
  });

  it("refuses unknown people, ids and names", async () => {
    for (const target of [
      "nobody@example.test",
      randomUUID(),
      "No such workspace",
    ]) {
      expect(
        await modules.enable.enableDeploy(modules.db, target),
      ).toMatchObject({
        ok: false,
        reason: "not_found",
      });
    }
  });
});
