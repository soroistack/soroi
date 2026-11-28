import { randomUUID } from "node:crypto";
import type { TRPCContext } from "~/platform/trpc";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("workspaces router (database)", () => {
  let modules: Awaited<ReturnType<typeof loadModules>>;
  const userIds: string[] = [];
  const workspaceIds: string[] = [];

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const trpc = await import("~/platform/trpc");
    const { workspacesRouter } =
      await import("~/features/workspaces/server/router");
    const service = await import("~/features/workspaces/server/service");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const drizzle = await import("drizzle-orm");
    const createCaller = trpc.createCallerFactory(workspacesRouter);
    return { db, pool, trpc, createCaller, service, user, Workspace, drizzle };
  }

  async function createUser(name: string) {
    const id = randomUUID();
    const email = `${id}@example.test`;
    await modules.db.insert(modules.user).values({ id, name, email });
    userIds.push(id);
    const workspace = await modules.service.createPersonalWorkspace(
      modules.db,
      { id, name },
    );
    workspaceIds.push(workspace.id);
    return { id, name, email, workspaceId: workspace.id };
  }

  function contextFor(
    account: { id: string; name: string; email: string },
    workspaceId?: string,
    connectionParams: TRPCContext["connectionParams"] = null,
  ): TRPCContext {
    const headers = new Headers();
    if (workspaceId) headers.set(modules.trpc.WORKSPACE_HEADER, workspaceId);
    const session = {
      user: { ...account, emailVerified: true },
      session: { userId: account.id },
    } as unknown as TRPCContext["session"];
    return { db: modules.db, headers, session, connectionParams };
  }

  function callerFor(
    account: { id: string; name: string; email: string },
    workspaceId?: string,
  ) {
    return modules.createCaller(contextFor(account, workspaceId));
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
  });

  afterAll(async () => {
    const { db, user, Workspace, drizzle, pool } = modules;
    if (workspaceIds.length > 0)
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    if (userIds.length > 0)
      await db.delete(user).where(drizzle.inArray(user.id, userIds));
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("shows only the caller's own workspaces", async () => {
    const ada = await createUser("Ada");
    const bob = await createUser("Bob");

    const me = await callerFor(ada).me();
    expect(me.current).toMatchObject({
      id: ada.workspaceId,
      name: "Ada's workspace",
      status: "active",
      role: "owner",
    });
    expect(me.workspaces.map((workspace) => workspace.id)).toEqual([
      ada.workspaceId,
    ]);

    await expect(callerFor(ada, bob.workspaceId).me()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("lets owners rename and blocks members and suspended workspaces", async () => {
    const owner = await createUser("Cleo");
    const member = await createUser("Dan");
    const { WorkspaceMember } =
      await import("~/features/workspaces/server/schema");
    await modules.db.insert(WorkspaceMember).values({
      workspaceId: owner.workspaceId,
      userId: member.id,
      role: "member",
    });

    expect(
      await callerFor(owner).rename({ name: "Mission one" }),
    ).toMatchObject({ name: "Mission one" });

    await expect(
      callerFor(member, owner.workspaceId).rename({ name: "Taken over" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await modules.service.setWorkspaceStatus(
      modules.db,
      owner.workspaceId,
      "suspended",
    );
    const me = await callerFor(owner).me();
    expect(me.current.status).toBe("suspended");
    await expect(
      callerFor(owner).rename({ name: "Escape" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("scopes subscriptions to the workspace in connectionParams", async () => {
    const owner = await createUser("Eve");
    const member = await createUser("Finn");
    const { WorkspaceMember } =
      await import("~/features/workspaces/server/schema");
    await modules.db.insert(WorkspaceMember).values({
      workspaceId: owner.workspaceId,
      userId: member.id,
      role: "member",
    });
    const { createTRPCRouter, workspaceProcedure, WORKSPACE_CONNECTION_PARAM } =
      modules.trpc;
    const probe = createTRPCRouter({
      watch: workspaceProcedure.subscription(async function* ({ ctx }) {
        yield await Promise.resolve(ctx.workspace.id);
      }),
      read: workspaceProcedure.query(({ ctx }) => ctx.workspace.id),
    });
    const createProbe = modules.trpc.createCallerFactory(probe);
    const params = (workspaceId: string) => ({
      [WORKSPACE_CONNECTION_PARAM]: workspaceId,
    });
    async function first(iterable: AsyncIterable<string>) {
      for await (const value of iterable) return value;
      return null;
    }

    const scoped = createProbe(
      contextFor(member, undefined, params(owner.workspaceId)),
    );
    expect(await first(await scoped.watch())).toBe(owner.workspaceId);
    // Queries and mutations read only the header.
    expect(await scoped.read()).toBe(member.workspaceId);

    const unscoped = createProbe(contextFor(member));
    expect(await first(await unscoped.watch())).toBe(member.workspaceId);

    const stranger = await createUser("Gus");
    const foreign = createProbe(
      contextFor(stranger, undefined, params(owner.workspaceId)),
    );
    await expect(foreign.watch()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
