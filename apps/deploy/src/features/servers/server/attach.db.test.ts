import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SUPERADMIN_EMAIL } from "~/features/accounts/server/superadmin";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)(
  "attach an existing app server (database)",
  () => {
    const prefix = `test-${randomUUID().slice(0, 8)}`;
    const clock = createManualClock();
    const fake: FakeHetzner = createFakeHetzner({
      seed: false,
      clock,
      actionDurationMs: 2000,
    });
    const fakes = new Map<string, FakeHetzner>();
    const providers = fakeProjectProviders(fakes);
    const hetzner = createHetznerProvider(
      createHetznerClient({
        token: "test-token",
        baseUrl: "http://hetzner.test/v1",
        fetch: fake.fetch,
      }),
    );
    const userIds: string[] = [];
    const workspaceIds: string[] = [];
    let ownerId = "";
    let ownerCreated = false;
    let projectId = "";
    let m: Awaited<ReturnType<typeof load>>;

    async function load() {
      const { db, pool } = await import("~/platform/db");
      const operations = await import("~/features/operations/server/service");
      const { createRegistry } =
        await import("~/features/operations/server/registry");
      const { createServerOperations } =
        await import("~/features/servers/server/operations");
      const attach = await import("~/features/servers/server/attach");
      const apps = await import("~/features/apps/server/service");
      const { AppServer } = await import("~/features/apps/server/schema");
      const { CloudResource } =
        await import("~/features/cloud-resources/server/schema");
      const { HetznerProject } =
        await import("~/features/project-pool/server/schema");
      const { Workspace, WorkspaceMember } =
        await import("~/features/workspaces/server/schema");
      const workspaces = await import("~/features/workspaces/server/service");
      const { user } = await import("~/features/accounts/server/auth-schema");
      const { OperationPlan } =
        await import("~/features/operations/server/schema");
      const drizzle = await import("drizzle-orm");
      const ops = createServerOperations({
        providers,
        clock: {
          now: () => clock.now(),
          sleep: (ms: number) => clock.advance(ms),
        },
      });
      return {
        db,
        pool,
        operations,
        attach,
        apps,
        AppServer,
        CloudResource,
        HetznerProject,
        Workspace,
        WorkspaceMember,
        workspaces,
        user,
        OperationPlan,
        drizzle,
        deps: {
          registry: createRegistry(Object.values(ops)),
          guards: {
            checkQuota: () => Promise.resolve({ ok: true as const }),
            checkSpendCap: () => Promise.resolve({ ok: true as const }),
          },
        },
      };
    }

    // A new workspace in the test project. The platform owner joins it when asked.
    async function member(options: { asOwner: boolean }) {
      const { db, user, Workspace, WorkspaceMember, workspaces, drizzle } = m;
      const id = randomUUID();
      await db
        .insert(user)
        .values({ id, name: "Attach tester", email: `${id}@example.test` });
      userIds.push(id);
      const created = await workspaces.createPersonalWorkspace(db, {
        id,
        name: "Attach tester",
      });
      workspaceIds.push(created.id);
      const [workspace] = await db
        .update(Workspace)
        .set({ hetznerProjectId: projectId })
        .where(drizzle.eq(Workspace.id, created.id))
        .returning();
      if (!workspace) throw new Error("No workspace row.");
      if (options.asOwner) {
        await db.insert(WorkspaceMember).values({
          workspaceId: workspace.id,
          userId: ownerId,
          role: "owner",
        });
      }
      const userId = options.asOwner ? ownerId : id;
      const actor: Actor = { type: "user", userId };
      return { workspace, actor, user: { id: userId } };
    }

    type Member = Awaited<ReturnType<typeof member>>;

    // A server made in the Hetzner console, without Dokkr's labels.
    async function consoleServer(serverType = "cx23") {
      const created = await hetzner.createServer({
        name: `${prefix}-${randomUUID().slice(0, 6)}`,
        serverType,
        image: "ubuntu-24.04",
        location: "hel1",
      });
      await clock.advance(5000);
      return created.server;
    }

    function plan(acting: Member, input: unknown) {
      return m.operations.planOperation(
        m.db,
        {
          workspace: acting.workspace,
          actor: acting.actor,
          operation: "server.attach_app_server",
          input,
        },
        m.deps,
      );
    }

    async function attach(acting: Member, input: unknown) {
      const planned = await plan(acting, input);
      if (!planned.ok) throw new Error(planned.message);
      if (planned.plan.status === "pending") {
        const approved = await m.operations.approvePlan(m.db, {
          planId: planned.plan.id,
          workspace: acting.workspace,
          user: acting.user,
        });
        if (!approved.ok) throw new Error(approved.message);
      }
      const executed = await m.operations.executePlan(
        m.db,
        {
          planId: planned.plan.id,
          workspace: acting.workspace,
          actor: acting.actor,
        },
        m.deps,
      );
      if (!executed.ok) throw new Error(executed.message);
      return executed.result as { id: string; name: string };
    }

    beforeAll(async () => {
      vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
      vi.stubEnv("BASE_URL", "https://dokkr.test");
      vi.stubEnv("AUTH_SECRET", "test-secret-test-secret");
      vi.stubEnv(
        "ENCRYPTION_KEYS",
        `v1:${Buffer.alloc(32, 7).toString("base64")}`,
      );
      m = await load();
      const [project] = await m.db
        .insert(m.HetznerProject)
        .values({
          name: `${prefix}-project`,
          encryptedToken: "v1:x:y:z",
          acceptsWorkspaces: false,
        })
        .returning();
      if (!project) throw new Error("No project row.");
      projectId = project.id;
      fakes.set(projectId, fake);
      const [existing] = await m.db
        .select({ id: m.user.id })
        .from(m.user)
        .where(m.drizzle.eq(m.user.email, SUPERADMIN_EMAIL));
      if (existing) {
        ownerId = existing.id;
      } else {
        ownerId = randomUUID();
        ownerCreated = true;
        await m.db.insert(m.user).values({
          id: ownerId,
          name: "Owner",
          email: SUPERADMIN_EMAIL,
          emailVerified: true,
        });
      }
    });

    afterAll(async () => {
      const { db, drizzle, pool } = m;
      await db
        .delete(m.CloudResource)
        .where(drizzle.eq(m.CloudResource.hetznerProjectId, projectId));
      if (workspaceIds.length > 0) {
        await db
          .delete(m.OperationPlan)
          .where(drizzle.inArray(m.OperationPlan.workspaceId, workspaceIds));
        await db
          .delete(m.Workspace)
          .where(drizzle.inArray(m.Workspace.id, workspaceIds));
      }
      if (userIds.length > 0) {
        await db.delete(m.user).where(drizzle.inArray(m.user.id, userIds));
      }
      if (ownerCreated) {
        await db.delete(m.user).where(drizzle.eq(m.user.id, ownerId));
      }
      await db
        .delete(m.HetznerProject)
        .where(drizzle.like(m.HetznerProject.name, `${prefix}%`));
      await pool.end();
      vi.unstubAllEnvs();
    });

    it("labels the server, adds the three firewalls and registers an attached app server", async () => {
      const owner = await member({ asOwner: true });
      const server = await consoleServer();

      const listed = await m.attach.listAttachableServers(
        m.db,
        {
          workspace: owner.workspace,
          userId: ownerId,
        },
        { providers },
      );
      expect(listed.find((row) => row.hetznerId === server.id)?.problem).toBe(
        null,
      );

      const result = await attach(owner, {
        hetznerId: server.id,
        name: "old-box",
      });

      const fresh = await hetzner.getServer(server.id);
      expect(fresh?.labels["orbit.managed"]).toBe("true");
      expect(fresh?.firewallIds).toHaveLength(3);
      const [row] = await m.db
        .select()
        .from(m.AppServer)
        .where(m.drizzle.eq(m.AppServer.serverResourceId, result.id));
      expect(row?.attached).toBe(true);
      expect(row?.status).toBe("provisioning");
      expect(row?.agentTokenHash).toBe(null);
    });

    it("gives a one-time install command whose token opens only the newest script", async () => {
      const owner = await member({ asOwner: true });
      const server = await consoleServer();
      const { id } = await attach(owner, {
        hetznerId: server.id,
        name: "box-2",
      });

      const first = await m.attach.issueAttachCommand(m.db, {
        workspaceId: owner.workspace.id,
        userId: ownerId,
        serverId: id,
      });
      const second = await m.attach.issueAttachCommand(m.db, {
        workspaceId: owner.workspace.id,
        userId: ownerId,
        serverId: id,
      });
      const tokenOf = (command: string | undefined) =>
        /Bearer (\S+)"/.exec(command ?? "")?.[1] ?? "";
      expect(second?.command).toMatch(
        /^curl -sSL -H "Authorization: Bearer oap_\S+" https:\/\/dokkr\.test\/api\/agent\/install \| bash$/,
      );

      const now = new Date();
      expect(
        await m.apps.attachInstallScript(m.db, {
          bootstrapToken: tokenOf(first?.command),
          now,
          agentSha256: "a".repeat(64),
        }),
      ).toBe(null);
      const script = await m.apps.attachInstallScript(m.db, {
        bootstrapToken: tokenOf(second?.command),
        now,
        agentSha256: "a".repeat(64),
      });
      expect(script).toContain("Turns this server into a Dokkr app server.");
      const config =
        /echo '([A-Za-z0-9+/=]+)' \| base64 -d > '\/etc\/orbit\/agent\.json'/.exec(
          script ?? "",
        )?.[1];
      expect(
        JSON.parse(Buffer.from(config ?? "", "base64").toString("utf8")),
      ).toMatchObject({
        baseUrl: "https://dokkr.test",
        bootstrapToken: tokenOf(second?.command),
        mode: "host",
      });
    });

    it("gives no install command for an app server Dokkr created", async () => {
      const owner = await member({ asOwner: true });
      const server = await consoleServer();
      const resource = await (
        await import("~/features/cloud-resources/server/service")
      ).recordResource(m.db, {
        workspaceId: owner.workspace.id,
        projectId,
        kind: "server",
        data: server,
        name: "created-by-dokkr",
      });
      await m.apps.registerAppServer(m.db, {
        workspaceId: owner.workspace.id,
        serverResourceId: resource.id,
        bootstrapTokenHash: "hash-from-cloud-init",
        now: new Date(),
      });

      await expect(
        m.attach.issueAttachCommand(m.db, {
          workspaceId: owner.workspace.id,
          userId: ownerId,
          serverId: resource.id,
        }),
      ).rejects.toThrow(/needs no install command/);
    });

    it("refuses Arm servers and servers Dokkr already manages", async () => {
      const owner = await member({ asOwner: true });
      const arm = await consoleServer("cax11");
      await expect(
        plan(owner, { hetznerId: arm.id, name: "arm-box" }),
      ).rejects.toThrow(/x86/);

      const box = await consoleServer();
      await attach(owner, { hetznerId: box.id, name: "box-3" });
      await expect(
        plan(owner, { hetznerId: box.id, name: "box-4" }),
      ).rejects.toThrow(/already manages/);
    });

    it("hides attaching from everyone but the platform owner", async () => {
      const stranger = await member({ asOwner: false });
      const server = await consoleServer();

      expect(
        await m.attach.listAttachableServers(
          m.db,
          {
            workspace: stranger.workspace,
            userId: stranger.user.id,
          },
          { providers },
        ),
      ).toEqual([]);
      await expect(
        plan(stranger, { hetznerId: server.id, name: "not-mine" }),
      ).rejects.toThrow(/not found/);
    });
  },
);
