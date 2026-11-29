import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const databaseUrl = process.env.TEST_DATABASE_URL;
const TOKEN = `test-token-${"x".repeat(52)}`;

describe.skipIf(!databaseUrl)("project pool service (database)", () => {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const accept = () => Promise.resolve({ ok: true as const });

  let modules: Awaited<ReturnType<typeof loadModules>>;
  const workspaceIds: string[] = [];

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const service = await import("~/features/project-pool/server/service");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const drizzle = await import("drizzle-orm");
    return { db, pool, service, HetznerProject, Workspace, drizzle };
  }

  async function createWorkspaces(total: number) {
    const rows = await modules.db
      .insert(modules.Workspace)
      .values(
        Array.from({ length: total }, (_, index) => ({
          name: `${prefix} workspace ${index}`,
        })),
      )
      .returning({ id: modules.Workspace.id });
    workspaceIds.push(...rows.map((row) => row.id));
    return rows.map((row) => row.id);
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
    const { db, Workspace, HetznerProject, drizzle, pool } = modules;
    if (workspaceIds.length > 0)
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    await db
      .delete(HetznerProject)
      .where(drizzle.like(HetznerProject.name, `${prefix}%`));
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("stores the token encrypted and never lists it", async () => {
    const { db, service, HetznerProject, drizzle } = modules;
    const result = await service.addProject(
      db,
      {
        name: `${prefix}-encrypted`,
        purpose: "backups",
        maxWorkspaces: 5,
        acceptsWorkspaces: false,
        token: TOKEN,
      },
      accept,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(JSON.stringify(result)).not.toContain(TOKEN);

    const [stored] = await db
      .select({ encryptedToken: HetznerProject.encryptedToken })
      .from(HetznerProject)
      .where(drizzle.eq(HetznerProject.id, result.project.id));
    expect(stored?.encryptedToken).toMatch(/^v1:/);
    expect(stored?.encryptedToken).not.toContain(TOKEN);
    expect(await service.getProjectToken(db, result.project.id)).toBe(TOKEN);

    const listed = await service.listProjects(db);
    const mine = listed.find((project) => project.id === result.project.id);
    expect(mine).toBeDefined();
    expect(Object.keys(mine ?? {})).not.toContain("encryptedToken");
    expect(JSON.stringify(listed)).not.toContain(stored?.encryptedToken);
  });

  it("rejects a duplicate name and a token the validator refuses", async () => {
    const { db, service } = modules;
    const input = {
      name: `${prefix}-dup`,
      purpose: "operator" as const,
      maxWorkspaces: 1,
      acceptsWorkspaces: false,
      token: TOKEN,
    };
    expect((await service.addProject(db, input, accept)).ok).toBe(true);
    expect(await service.addProject(db, input, accept)).toEqual({
      ok: false,
      reason: "name_taken",
    });
    const refused = await service.addProject(
      db,
      { ...input, name: `${prefix}-refused` },
      () => Promise.resolve({ ok: false, reason: "unauthorized" }),
    );
    expect(refused).toMatchObject({ ok: false, reason: "invalid_token" });
  });

  it("replaces a token without returning it", async () => {
    const { db, service } = modules;
    const added = await service.addProject(
      db,
      {
        name: `${prefix}-rotate`,
        purpose: "operator",
        maxWorkspaces: 1,
        acceptsWorkspaces: false,
        token: TOKEN,
      },
      accept,
    );
    if (!added.ok) throw new Error("addProject failed");
    const newToken = `${TOKEN}-new`;
    const replaced = await service.replaceProjectToken(
      db,
      { projectId: added.project.id, token: newToken },
      accept,
    );
    expect(replaced).toEqual({ ok: true });
    expect(await service.getProjectToken(db, added.project.id)).toBe(newToken);
  });

  it("fills projects by capacity under concurrent placements", async (context) => {
    const { db, service, HetznerProject, drizzle } = modules;
    // Exact counts need a pool without other accepting projects. A shared test database may have some.
    const others = await db
      .select({ id: HetznerProject.id })
      .from(HetznerProject)
      .where(
        drizzle.and(
          drizzle.eq(HetznerProject.purpose, "workspaces"),
          drizzle.eq(HetznerProject.acceptsWorkspaces, true),
          drizzle.notLike(HetznerProject.name, `${prefix}%`),
        ),
      );
    if (others.length > 0)
      context.skip("other accepting projects exist in the test database");

    const big = await service.addProject(
      db,
      {
        name: `${prefix}-big`,
        purpose: "workspaces",
        maxWorkspaces: 3,
        acceptsWorkspaces: true,
        token: TOKEN,
      },
      accept,
    );
    const small = await service.addProject(
      db,
      {
        name: `${prefix}-small`,
        purpose: "workspaces",
        maxWorkspaces: 1,
        acceptsWorkspaces: true,
        token: TOKEN,
      },
      accept,
    );
    const closed = await service.addProject(
      db,
      {
        name: `${prefix}-closed`,
        purpose: "workspaces",
        maxWorkspaces: 100,
        acceptsWorkspaces: false,
        token: TOKEN,
      },
      accept,
    );
    if (!big.ok || !small.ok || !closed.ok) throw new Error("setup failed");

    const ids = await createWorkspaces(7);
    const results = await Promise.all(
      ids.map((id) => service.assignWorkspaceToProject(db, id)),
    );
    const placed = results.flatMap((result) =>
      result.ok ? [result.projectId] : [],
    );
    const count = (projectId: string) =>
      placed.filter((id) => id === projectId).length;

    expect(count(big.project.id)).toBe(3);
    expect(count(small.project.id)).toBe(1);
    expect(count(closed.project.id)).toBe(0);
    expect(results.filter((result) => !result.ok)).toEqual(
      Array.from({ length: 3 }, () => ({ ok: false, reason: "no_capacity" })),
    );

    const listed = await service.listProjects(db);
    expect(listed.find((p) => p.id === big.project.id)?.workspaceCount).toBe(3);
  });

  it("never overfills any project under concurrent placements", async () => {
    const { db, service } = modules;
    const tight = await service.addProject(
      db,
      {
        name: `${prefix}-tight`,
        purpose: "workspaces",
        maxWorkspaces: 1,
        acceptsWorkspaces: true,
        token: TOKEN,
      },
      accept,
    );
    if (!tight.ok) throw new Error("setup failed");
    const ids = await createWorkspaces(6);
    const results = await Promise.all(
      ids.map((id) => service.assignWorkspaceToProject(db, id)),
    );
    for (const result of results) {
      expect(result).toSatisfy(
        (value: typeof result) => value.ok || value.reason === "no_capacity",
      );
    }
    for (const project of await service.listProjects(db)) {
      if (project.acceptsWorkspaces)
        expect(project.workspaceCount).toBeLessThanOrEqual(
          project.maxWorkspaces,
        );
    }
  });

  it("updates a project and keeps a placed workspace in its project", async () => {
    const { db, service } = modules;
    const added = await service.addProject(
      db,
      {
        name: `${prefix}-editable`,
        purpose: "workspaces",
        maxWorkspaces: 1,
        acceptsWorkspaces: false,
        token: TOKEN,
      },
      accept,
    );
    if (!added.ok) throw new Error("setup failed");
    const small = added.project;
    const updated = await service.updateProject(db, {
      projectId: small.id,
      name: `${prefix}-editable-renamed`,
      maxWorkspaces: 2,
      acceptsWorkspaces: true,
    });
    expect(updated).toMatchObject({
      ok: true,
      project: { name: `${prefix}-editable-renamed`, maxWorkspaces: 2 },
    });

    const [id] = await createWorkspaces(1);
    if (!id) throw new Error("setup failed");
    const first = await service.assignWorkspaceToProject(db, id);
    expect(first.ok).toBe(true);
    expect(await service.assignWorkspaceToProject(db, id)).toEqual(first);
    expect(
      await service.updateProject(db, {
        projectId: randomUUID(),
        name: `${prefix}-ghost`,
        maxWorkspaces: 1,
        acceptsWorkspaces: false,
      }),
    ).toEqual({ ok: false, reason: "not_found" });
  });
});
