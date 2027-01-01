import type { TRPCContext } from "~/platform/trpc";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";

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
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const { ApprovalStepUp } =
      await import("~/features/operations/server/schema");
    const { AuditEvent } = await import("~/features/audit/server/schema");
    const drizzle = await import("drizzle-orm");
    const createCaller = trpc.createCallerFactory(workspacesRouter);
    return {
      db,
      pool,
      trpc,
      createCaller,
      service,
      Workspace,
      ApprovalStepUp,
      AuditEvent,
      drizzle,
    };
  }

  async function createUser(name: string) {
    const person = await identityPeople.createTestPerson({ name });
    userIds.push(person.id);
    const workspace = await identityPeople.createTestWorkspace(
      modules.db,
      person,
    );
    workspaceIds.push(workspace.id);
    return { ...person, workspaceId: workspace.id };
  }

  // The Soroi session's active workspace comes from the suite's workspace switcher. The header names another one.
  function contextFor(
    account: { id: string; name: string; email: string },
    options: {
      active?: string | null;
      header?: string;
      connectionParams?: TRPCContext["connectionParams"];
      sessionId?: string;
      reauthAt?: Date | null;
    } = {},
  ): TRPCContext {
    const headers = new Headers();
    if (options.header)
      headers.set(modules.trpc.WORKSPACE_HEADER, options.header);
    return {
      db: modules.db,
      headers,
      session: {
        user: { ...account, emailVerified: true },
        session: {
          id: options.sessionId ?? "session",
          method: "password",
          workspaceId: options.active ?? null,
          reauthAt:
            options.reauthAt === undefined ? new Date() : options.reauthAt,
          providerEmail: null,
        },
      },
      connectionParams: options.connectionParams ?? null,
    };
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
    const { db, Workspace, ApprovalStepUp, AuditEvent, drizzle, pool } =
      modules;
    await db
      .delete(ApprovalStepUp)
      .where(drizzle.like(ApprovalStepUp.sessionId, "approval-test-%"));
    if (workspaceIds.length > 0) {
      await db
        .delete(AuditEvent)
        .where(drizzle.inArray(AuditEvent.workspaceId, workspaceIds));
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    }
    await identityPeople.deleteTestIdentity({ userIds, workspaceIds });
    await identityPeople.closeTestIdentity();
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("acts on the session's active workspace and shows only the caller's workspaces", async () => {
    const ada = await createUser("Ada");
    const bob = await createUser("Bob");

    const me = await modules
      .createCaller(contextFor(ada, { active: ada.workspaceId }))
      .me();
    expect(me.current).toMatchObject({
      id: ada.workspaceId,
      name: "Ada's workspace",
      status: "active",
      role: "owner",
    });
    expect(me.workspaces.map((workspace) => workspace.id)).toEqual([
      ada.workspaceId,
    ]);

    await expect(
      modules.createCaller(contextFor(ada, { active: bob.workspaceId })).me(),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "You are not a member of this workspace.",
    });
    await expect(
      modules
        .createCaller(
          contextFor(ada, { active: ada.workspaceId, header: bob.workspaceId }),
        )
        .me(),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      modules.createCaller(contextFor(ada)).me(),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("refuses a Soroi workspace without Deploy", async () => {
    const cleo = await createUser("Cleo");
    const side = await identityPeople.createSoroiWorkspace(
      cleo,
      "Side projects",
    );
    workspaceIds.push(side.id);

    await expect(
      modules.createCaller(contextFor(cleo, { active: side.id })).me(),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Deploy is not enabled for this workspace.",
    });
    const me = await modules
      .createCaller(contextFor(cleo, { active: cleo.workspaceId }))
      .me();
    expect(me.workspaces.map((workspace) => workspace.id)).toEqual([
      cleo.workspaceId,
    ]);
    expect(me.soroiWorkspaces).toEqual([
      {
        id: cleo.workspaceId,
        name: "Cleo's workspace",
        role: "owner",
        itemCount: 0,
      },
      { id: side.id, name: "Side projects", role: "owner", itemCount: 0 },
    ]);
  });

  it("takes roles from Soroi members and refreshes the cached name", async () => {
    const owner = await createUser("Dana");
    const member = await identityPeople.createTestPerson({ name: "Eli" });
    userIds.push(member.id);
    await identityPeople.addTestMember(owner.workspaceId, member.id, "member");

    const asMember = await modules
      .createCaller(contextFor(member, { active: owner.workspaceId }))
      .me();
    expect(asMember.current.role).toBe("member");

    const { identityDb } =
      await import("~/features/accounts/server/identity-db");
    const { IdentityWorkspace } =
      await import("~/features/accounts/server/identity-tables");
    await (
      await identityDb()
    )
      .update(IdentityWorkspace)
      .set({ name: "Mission one" })
      .where(modules.drizzle.eq(IdentityWorkspace.id, owner.workspaceId));
    const renamed = await modules
      .createCaller(contextFor(owner, { active: owner.workspaceId }))
      .me();
    expect(renamed.current.name).toBe("Mission one");
    const row = await modules.service.getWorkspaceRow(
      modules.db,
      owner.workspaceId,
    );
    expect(row?.name).toBe("Mission one");

    await identityPeople.removeTestMember(owner.workspaceId, member.id);
    await expect(
      modules
        .createCaller(contextFor(member, { active: owner.workspaceId }))
        .me(),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("scopes subscriptions to the workspace in connectionParams", async () => {
    const owner = await createUser("Eve");
    const member = await createUser("Finn");
    await identityPeople.addTestMember(owner.workspaceId, member.id, "member");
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
      contextFor(member, {
        active: member.workspaceId,
        connectionParams: params(owner.workspaceId),
      }),
    );
    expect(await first(await scoped.watch())).toBe(owner.workspaceId);
    // Queries and mutations read only the header.
    expect(await scoped.read()).toBe(member.workspaceId);

    const unscoped = createProbe(
      contextFor(member, { active: member.workspaceId }),
    );
    expect(await first(await unscoped.watch())).toBe(member.workspaceId);

    const stranger = await createUser("Gus");
    const foreign = createProbe(
      contextFor(stranger, {
        active: stranger.workspaceId,
        connectionParams: params(owner.workspaceId),
      }),
    );
    await expect(foreign.watch()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("ignores bearer tokens: only the Soroi cookie signs in", async () => {
    const context = await modules.trpc.createTRPCContext({
      headers: new Headers({ authorization: "Bearer soroi_not_a_cookie" }),
    });
    expect(context.session).toBeNull();
  });

  it("lets owners and admins change the approval level and logs it", async () => {
    const owner = await createUser("Gus");
    const admin = await identityPeople.createTestPerson({ name: "Hana" });
    userIds.push(admin.id);
    await identityPeople.addTestMember(owner.workspaceId, admin.id, "admin");
    const member = await identityPeople.createTestPerson({ name: "Ivo" });
    userIds.push(member.id);
    await identityPeople.addTestMember(owner.workspaceId, member.id, "member");

    const asOwner = modules.createCaller(
      contextFor(owner, { active: owner.workspaceId }),
    );
    expect((await asOwner.me()).current.approvalLevel).toBe("all_2fa");

    const setAs = (person: typeof admin) =>
      modules
        .createCaller(contextFor(person, { active: owner.workspaceId }))
        .setApprovalLevel({ level: "all" });
    await expect(setAs(member)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await setAs(admin);
    expect((await asOwner.me()).current.approvalLevel).toBe("all");
    const events = await modules.db
      .select()
      .from(modules.AuditEvent)
      .where(
        modules.drizzle.eq(modules.AuditEvent.workspaceId, owner.workspaceId),
      );
    expect(events).toEqual([
      expect.objectContaining({
        type: "workspace.approval_level_changed",
        details: { from: "all_2fa", to: "all" },
      }),
    ]);
  });

  it("asks for a new Account check on each approval only on all + 2FA", async () => {
    const owner = await createUser("Ivo");
    const { createTRPCRouter, workspaceProcedure, createCallerFactory } =
      modules.trpc;
    const probe = createCallerFactory(
      createTRPCRouter({
        things: createTRPCRouter({
          confirm: workspaceProcedure.mutation(() => "done"),
        }),
      }),
    );
    const sessionId = `approval-test-${owner.workspaceId}`;
    const confirmAs = (reauthAt: Date | null) =>
      probe(
        contextFor(owner, { active: owner.workspaceId, sessionId, reauthAt }),
      ).things.confirm();

    const asOwner = modules.createCaller(
      contextFor(owner, { active: owner.workspaceId }),
    );
    await asOwner.setApprovalLevel({ level: "all" });
    expect(await confirmAs(null)).toBe("done");

    await asOwner.setApprovalLevel({ level: "all_2fa" });
    await expect(confirmAs(null)).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    const checked = new Date(Date.now() - 60_000);
    expect(await confirmAs(checked)).toBe("done");
    await expect(confirmAs(checked)).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    expect(await confirmAs(new Date())).toBe("done");
  });
});
