import { generateKeyPairSync, randomUUID } from "node:crypto";
import type { GitProviders } from "~/features/apps/server/git-providers";
import type { OperationsDeps } from "~/features/operations/server/service";
import { beforeAll, describe, expect, it } from "vitest";
import { HOST_PROTOCOL_VERSION } from "~/features/apps/host-protocol";
import {
  TEST_HOST_KEY,
  useBackupBoxProject,
} from "~/features/backup-boxes/server/backup-box-test-project";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import {
  createEncryption,
  generateToken,
  hashToken,
} from "~/platform/encryption";
import { createGithubClient } from "~/providers/github/client";
import { createGitlabClient } from "~/providers/gitlab/client";

const databaseUrl = process.env.TEST_DATABASE_URL;

const box = createEncryption([`v1:${Buffer.alloc(32, 7).toString("base64")}`]);
const INSTALLATION = String(5_000_000 + Math.floor(Math.random() * 1_000_000));
const HEAD = "a".repeat(40);
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

function urlOf(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

// Just enough of GitHub for app.create and app.deploy.
const githubFetch: typeof globalThis.fetch = (input, init) => {
  const path = new URL(urlOf(input)).pathname;
  if (
    (init?.method ?? "GET") === "POST" &&
    path === `/app/installations/${INSTALLATION}/access_tokens`
  ) {
    return Promise.resolve(
      Response.json({
        token: `ghs_${randomUUID().replaceAll("-", "")}`,
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      }),
    );
  }
  if (path === "/repos/acme/shop") {
    return Promise.resolve(
      Response.json({
        id: 777,
        full_name: "acme/shop",
        default_branch: "main",
        private: true,
        clone_url: "https://github.com/acme/shop.git",
      }),
    );
  }
  if (path.startsWith("/repos/acme/shop/commits/")) {
    return Promise.resolve(
      Response.json({
        sha: HEAD,
        commit: { message: "Initial", author: { name: "Ada" } },
      }),
    );
  }
  if (path.startsWith("/repos/acme/shop/statuses/")) {
    return Promise.resolve(Response.json({}, { status: 201 }));
  }
  return Promise.resolve(
    Response.json({ message: "Not Found" }, { status: 404 }),
  );
};

describe.skipIf(!databaseUrl)(
  "shared Postgres on app servers (database)",
  () => {
    const t = useEdgeTestWorkspace(databaseUrl);
    const backups = useBackupBoxProject(t, box);
    const git: GitProviders = {
      github: createGithubClient({
        config: {
          appId: "1",
          privateKey,
          slug: "dokkr-test",
          clientId: "",
          clientSecret: "",
        },
        fetch: githubFetch,
      }),
      githubWebhookSecret: "secret",
      githubVerifiesUser: false,
      gitlab: createGitlabClient({
        config: {
          clientId: "c",
          clientSecret: "s",
          baseUrl: "https://gitlab.test",
        },
        fetch: () => Promise.resolve(Response.json({}, { status: 404 })),
      }),
    };
    let m: Awaited<ReturnType<typeof load>> | null = null;

    async function load() {
      const { cloudDeps, deps: edgeDeps } = t.get();
      const { createRegistry } =
        await import("~/features/operations/server/registry");
      const { createServerCatalog } =
        await import("~/features/servers/server/catalog");
      const { createServerOperations } =
        await import("~/features/servers/server/operations");
      const { createDnsOperations } =
        await import("~/features/dns/server/operations");
      const { createProjectOperations } =
        await import("~/features/projects/server/operations");
      const { createAppOperations } =
        await import("~/features/apps/server/operations");
      const { createAppDatabaseOperations } =
        await import("~/features/app-databases/server/operations");
      const { createAgentApi } =
        await import("~/features/databases/server/agent-api");
      const appsSchema = await import("~/features/apps/server/schema");
      const schema = await import("~/features/app-databases/server/schema");
      const { AgentCommand } =
        await import("~/features/databases/server/schema");
      const appServers = await import("~/features/apps/server/app-servers");
      const service = await import("~/features/app-databases/server/service");
      const envVars = await import("~/features/apps/server/env-vars");
      const serverDeps = {
        ...cloudDeps,
        catalog: createServerCatalog({ providers: cloudDeps.providers }),
        prepareAppServer: () =>
          Promise.resolve({
            userData: "#cloud-config\n",
            bootstrapTokenHash: hashToken(generateToken("oap")),
          }),
      };
      const appDeps = {
        ...serverDeps,
        git: () => Promise.resolve(git),
        secretBox: () => Promise.resolve(box),
        baseUrl: () => Promise.resolve("https://dokkr.test"),
        // Reaches the backup boxes in the backups project, which share the edge fake.
        providers: backups.providers,
      };
      const deps: OperationsDeps = {
        registry: createRegistry([
          ...Object.values(createServerOperations(serverDeps)),
          ...Object.values(createDnsOperations(serverDeps)),
          ...Object.values(createAppOperations(appDeps)),
          ...Object.values(createAppDatabaseOperations(appDeps)),
          createProjectOperations(serverDeps).setup,
        ]),
        guards: edgeDeps.guards,
      };
      const loaded = {
        git,
        box,
        baseUrl: "https://dokkr.test",
        now: () => new Date(),
      };
      const agentApi = createAgentApi({
        now: () => new Date(),
        sleep: () => Promise.resolve(),
        secretBox: () => Promise.resolve(box),
        agentBinary: () => Promise.resolve(null),
        appDeps: () => Promise.resolve(loaded),
        longPollMs: 0,
        checkEveryMs: 0,
        limits: {
          bootstrap: () => true,
          poll: () => true,
          result: () => true,
          log: () => true,
          appLogs: () => true,
        },
      });
      return {
        deps,
        agentApi,
        appsSchema,
        schema,
        AgentCommand,
        appServers,
        service,
        envVars,
      };
    }

    function mods() {
      if (!m) throw new Error("Not loaded.");
      return m;
    }

    beforeAll(async () => {
      m = await load();
      backupBoxId = (await backups.addBox("pg-app-databases")).id;
    });

    let backupBoxId = "";

    async function setBoxOpen(open: boolean) {
      const { db, drizzle } = t.get();
      const { BackupBox } =
        await import("~/features/backup-boxes/server/schema");
      await db
        .update(BackupBox)
        .set({ acceptsAccounts: open })
        .where(drizzle.eq(BackupBox.id, backupBoxId));
    }

    // Claims everything queued and reports success, so the instance is ready.
    async function settle(agentToken: string) {
      const claimed = await claim(agentToken);
      for (const envelope of claimed) {
        const output =
          envelope.command.type === "ensurePostgres"
            ? { kind: "postgres", version: "17.2 (Debian)" }
            : { kind: "none" };
        await report(agentToken, envelope.id, true, output);
      }
      return claimed;
    }

    // The server's sub-account and its password as Hetzner has it.
    async function backupAccountOf(appServerId: string) {
      const { db } = t.get();
      const { findBackupAccount, backupTargetOf } =
        await import("~/features/backup-boxes/server/service");
      const account = await findBackupAccount(db, appServerId);
      if (!account) throw new Error("No backup account.");
      const target = await backupTargetOf(db, account.id, box);
      if (!target) throw new Error("No backup target.");
      return { account, target };
    }

    type Member = Awaited<ReturnType<typeof t.createMember>>;

    async function plan(member: Member, operation: string, input: unknown) {
      const { db, operations } = t.get();
      const planned = await operations.planOperation(
        db,
        { workspace: member.workspace, actor: member.actor, operation, input },
        mods().deps,
      );
      if (!planned.ok) throw new Error(planned.message);
      return planned.plan;
    }

    async function run(member: Member, operation: string, input: unknown) {
      const { db, operations } = t.get();
      const planned = await operations.runOperation(
        db,
        { workspace: member.workspace, actor: member.actor, operation, input },
        mods().deps,
      );
      if (!planned.ok) throw new Error(planned.message);
      if ("execution" in planned) {
        if (!planned.execution.ok) throw new Error(planned.execution.message);
        return {
          planId: planned.plan.id,
          result: planned.execution.result as Record<string, unknown>,
        };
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
        mods().deps,
      );
      if (!executed.ok) throw new Error(executed.message);
      return {
        planId: planned.plan.id,
        result: executed.result as Record<string, unknown>,
      };
    }

    async function appServerMember() {
      const { db } = t.get();
      const member = await t.createMember();
      const server = await t.createServer(
        member,
        `apps-${member.user.id.slice(0, 6)}`,
      );
      const bootstrapToken = generateToken("oap");
      const profile = await mods().appServers.registerAppServer(db, {
        workspaceId: member.workspace.id,
        serverResourceId: server.id,
        bootstrapTokenHash: hashToken(bootstrapToken),
        now: new Date(),
      });
      const booted = await mods().agentApi.bootstrap(db, {
        body: { bootstrapToken, agentVersion: "test", mode: "host" },
        ip: "203.0.113.1",
      });
      const agentToken = (booted.body as { agentToken: string }).agentToken;
      return { member, server, profile, agentToken };
    }

    function poll(
      agentToken: string,
      hostProtocol: number | undefined,
      postgres?: unknown,
    ) {
      return mods().agentApi.poll(t.get().db, {
        authorization: `Bearer ${agentToken}`,
        body: {
          agentVersion: "test",
          binarySha256: null,
          metrics: null,
          hostMetrics: {
            cpuPercent: 10,
            memoryUsedBytes: 1e9,
            memoryTotalBytes: 4e9,
            diskUsedBytes: 1e9,
            diskTotalBytes: 4e10,
            apps: [],
            ...(postgres ? { postgres } : {}),
          },
          ...(hostProtocol === undefined ? {} : { hostProtocol }),
          running: [],
          setup: { state: "done", step: "done" },
        },
      });
    }

    interface Envelope {
      id: string;
      command: Record<string, unknown> & { type: string };
    }

    async function claim(
      agentToken: string,
      hostProtocol = HOST_PROTOCOL_VERSION,
    ) {
      const response = await poll(agentToken, hostProtocol);
      expect(response.status).toBe(200);
      return (response.body as { commands: Envelope[] }).commands;
    }

    function report(
      agentToken: string,
      commandId: string,
      ok: boolean,
      output: unknown = { kind: "none" },
    ) {
      return mods().agentApi.result(t.get().db, {
        authorization: `Bearer ${agentToken}`,
        body: { commandId, ok, error: ok ? null : "it broke", output },
      });
    }

    async function queuedCommands(appServerId: string) {
      const { db, drizzle } = t.get();
      const { AgentCommand } = mods();
      return db
        .select()
        .from(AgentCommand)
        .where(drizzle.eq(AgentCommand.appServerId, appServerId))
        .orderBy(AgentCommand.createdAt, AgentCommand.id);
    }

    async function imageApp(
      member: Member,
      serverId: string,
      name: string,
      extra: Record<string, unknown> = {},
    ) {
      const { result } = await run(member, "app.create", {
        serverId,
        name,
        source: { kind: "image" },
        ...extra,
      });
      return result as { id: string };
    }

    async function envOf(appId: string) {
      const { db } = t.get();
      return mods().envVars.readEnv(db, appId, box);
    }

    // Secrets must not show up in any stored plan, audit event or queued payload.
    async function expectNowhere(
      workspaceId: string,
      appServerId: string,
      secrets: string[],
    ) {
      const { db, drizzle, OperationPlan, AuditEvent } = t.get();
      const plans = await db
        .select()
        .from(OperationPlan)
        .where(drizzle.eq(OperationPlan.workspaceId, workspaceId));
      const events = await db
        .select()
        .from(AuditEvent)
        .where(drizzle.eq(AuditEvent.workspaceId, workspaceId));
      const commands = await queuedCommands(appServerId);
      const stored = JSON.stringify([
        plans,
        events,
        commands.map((row) => [row.payload, row.result, row.error]),
      ]);
      for (const secret of secrets) expect(stored).not.toContain(secret);
    }

    it("adds a free database: Postgres, role, env, reveal, all sealed and in order", async () => {
      const { db, drizzle } = t.get();
      const { member, server, profile, agentToken } = await appServerMember();
      const app = await imageApp(member, server.id, "shop");

      const planned = await plan(member, "app.add_database", { appId: app.id });
      expect(planned.paid).toBe(false);
      expect(planned.destructive).toBe(false);
      expect(planned.cost.monthlyCents).toBe(0);
      expect(planned.effects.join("\n")).toMatch(
        /Start Postgres 17 on server ".*", shared by its apps, with at most 512 MB/,
      );
      expect(planned.effects.join("\n")).toMatch(
        /Create database "shop" and role "shop"/,
      );
      expect(planned.effects.join("\n")).toMatch(
        /point-in-time restore for 14 days/,
      );

      const { result } = await run(member, "app.add_database", {
        appId: app.id,
      });
      expect(result).toMatchObject({
        database: "shop",
        user: "shop",
        host: "dokkr-postgres",
        port: 5432,
      });
      expect(JSON.stringify(result)).not.toMatch(/postgresql:\/\//);

      const env = await envOf(app.id);
      const password = env.PGPASSWORD ?? "";
      expect(password.length).toBeGreaterThan(30);
      expect(JSON.stringify(result)).not.toContain(password);
      expect(env.DATABASE_URL).toBe(
        `postgresql://shop:${encodeURIComponent(password)}@dokkr-postgres:5432/shop`,
      );
      expect(env).toMatchObject({
        PGHOST: "dokkr-postgres",
        PGPORT: "5432",
        PGDATABASE: "shop",
        PGUSER: "shop",
      });

      const commands = await queuedCommands(profile.id);
      expect(commands.map((row) => row.type)).toEqual([
        "ensurePostgres",
        "createAppDatabase",
      ]);
      const cipher = await db
        .select()
        .from(mods().schema.AppPostgres)
        .where(drizzle.eq(mods().schema.AppPostgres.appServerId, profile.id));
      const cipherPass = box.decrypt(
        cipher[0]?.encryptedBackupCipherPass ?? "",
      );
      // The server got its own SSH-only sub-account in a backup box.
      const { account, target } = await backupAccountOf(profile.id);
      expect(cipher[0]?.backupAccountId).toBe(account.id);
      expect(account.homeDirectory).toBe(`dokkr-pg/${profile.id}`);
      expect(target.password).toBe(
        t.state.fake.state.storageBoxSubaccountPasswords[
          account.hetznerSubaccountId
        ],
      );
      await expectNowhere(member.workspace.id, profile.id, [
        password,
        target.password,
        cipherPass,
      ]);

      // Agents on an older host protocol get nothing; a current agent gets both, opened.
      expect(await claim(agentToken, 1)).toEqual([]);
      expect(await claim(agentToken, 5)).toEqual([]);
      const claimed = await claim(agentToken, HOST_PROTOCOL_VERSION);
      expect(claimed.map((row) => row.command.type)).toEqual([
        "ensurePostgres",
        "createAppDatabase",
      ]);
      expect(claimed[0]?.command).toMatchObject({
        version: "17",
        memoryMb: 512,
        backup: {
          type: "sftp",
          host: account.host,
          port: 23,
          user: account.username,
          password: target.password,
          hostKeys: [TEST_HOST_KEY],
          credentialVersion: 1,
          path: "/postgres",
          cipherPass,
          retentionDays: 14,
        },
      });
      expect(claimed[1]?.command).toMatchObject({
        database: "shop",
        role: "shop",
        password,
      });

      for (const envelope of claimed) {
        const output =
          envelope.command.type === "ensurePostgres"
            ? { kind: "postgres", version: "17.2 (Debian)" }
            : { kind: "none" };
        expect(
          (await report(agentToken, envelope.id, true, output)).status,
        ).toBe(200);
      }
      // Exactly the SFTP target: no Object Storage endpoint or key rides along.
      expect(
        Object.keys(
          claimed[0]?.command.backup as Record<string, unknown>,
        ).sort(),
      ).toEqual([
        "cipherPass",
        "credentialVersion",
        "host",
        "hostKeys",
        "password",
        "path",
        "port",
        "retentionDays",
        "type",
        "user",
      ]);
      // The result wipes the sealed secrets.
      await expectNowhere(member.workspace.id, profile.id, [
        password,
        target.password,
        cipherPass,
      ]);
      for (const row of await queuedCommands(profile.id)) {
        expect(
          Object.keys(row.payload).some((key) => key.startsWith("encrypted")),
        ).toBe(false);
      }

      const view = await mods().service.getAppDatabase(db, {
        workspaceId: member.workspace.id,
        appId: app.id,
        userId: member.user.id,
      });
      expect(view.instance).toMatchObject({
        status: "ready",
        version: "17.2",
        memoryMb: 512,
        backupsOn: true,
      });
      expect(view.database).toMatchObject({ name: "shop", status: "ready" });
      expect(JSON.stringify(view)).not.toContain(password);
      expect(view.database?.tunnel.ssh).toMatch(
        /^ssh -N -L 15432:\/var\/lib\/dokkr\/postgres\/run\/\.s\.PGSQL\.5432 root@/,
      );
      expect(view.pendingReveals).toHaveLength(1);

      const revealId = view.pendingReveals[0]?.id ?? "";
      const other = await t.createMember();
      expect(
        await mods().service.revealAppDatabasePassword(
          db,
          { workspaceId: other.workspace.id, userId: other.user.id, revealId },
          box,
        ),
      ).toBeNull();
      const revealed = await mods().service.revealAppDatabasePassword(
        db,
        { workspaceId: member.workspace.id, userId: member.user.id, revealId },
        box,
      );
      expect(revealed).toMatchObject({
        database: "shop",
        role: "shop",
        password,
      });
      expect(revealed?.localUrl).toBe(
        `postgresql://shop:${encodeURIComponent(password)}@localhost:15432/shop`,
      );
      expect(
        await mods().service.revealAppDatabasePassword(
          db,
          {
            workspaceId: member.workspace.id,
            userId: member.user.id,
            revealId,
          },
          box,
        ),
      ).toBeNull();

      // A second app shares the same instance: no second ensurePostgres.
      const guestbook = await imageApp(member, server.id, "guestbook", {
        database: "shared",
      });
      expect(
        (await queuedCommands(profile.id)).map((row) => row.type).slice(2),
      ).toEqual(["createAppDatabase"]);
      expect((await envOf(guestbook.id)).PGDATABASE).toBe("guestbook");

      // Cannot add twice, cannot delete the app while it has a database.
      await expect(
        plan(member, "app.add_database", { appId: app.id }),
      ).rejects.toThrow(/already has a database/);
      await expect(
        plan(member, "app.delete", { appId: app.id }),
      ).rejects.toThrow(/Remove it first with remove_app_database/);

      // Another workspace cannot see it.
      await expect(
        plan(other, "app.add_database", { appId: app.id }),
      ).rejects.toThrow(/not found/i);
      expect(
        await mods().service.listSharedPostgres(db, other.workspace.id),
      ).toEqual([]);
      const listed = await mods().service.listSharedPostgres(
        db,
        member.workspace.id,
      );
      expect(listed).toHaveLength(1);
      expect(listed[0]?.usedBy.map((row) => row.name).sort()).toEqual([
        "guestbook",
        "shop",
      ]);
    });

    it("puts DATABASE_URL in place before the first deploy of a new app", async () => {
      const { member, server, profile, agentToken } = await appServerMember();
      const app = await imageApp(member, server.id, "blog", {
        source: { kind: "image", image: "ghcr.io/acme/blog:1" },
        database: "shared",
      });
      const commands = await queuedCommands(profile.id);
      expect(commands.map((row) => row.type)).toEqual([
        "ensurePostgres",
        "createAppDatabase",
        "deployApp",
      ]);
      const deploy = (await claim(agentToken)).find(
        (row) => row.command.type === "deployApp",
      );
      const env = deploy?.command.env as Record<string, string>;
      expect(env.DATABASE_URL).toMatch(
        /^postgresql:\/\/blog:.+@dokkr-postgres:5432\/blog$/,
      );
      expect(env.PGPASSWORD).toBe((await envOf(app.id)).PGPASSWORD);
      // The agent puts Postgres on this app's network only.
      expect(deploy?.command.app).toMatchObject({ sharedDatabase: true });
    });

    it("refuses when the server has no memory to spare", async () => {
      const { member, server } = await appServerMember();
      const heavy = await imageApp(member, server.id, "heavy", {
        memoryMb: 3500,
      });
      await expect(
        plan(member, "app.add_database", { appId: heavy.id }),
      ).rejects.toThrow(/has 4 GB of memory.*Postgres needs 512 MB/);
      await expect(
        plan(member, "app.create", {
          serverId: server.id,
          name: "big",
          source: { kind: "image" },
          memoryMb: 3500,
          database: "shared",
        }),
      ).rejects.toThrow(/Resize the server/);
    });

    it("rotates the password, then restarts the live app with it", async () => {
      const { db, drizzle } = t.get();
      const { member, server, profile, agentToken } = await appServerMember();
      const app = await imageApp(member, server.id, "shop", {
        database: "shared",
      });
      for (const envelope of await claim(agentToken)) {
        await report(
          agentToken,
          envelope.id,
          true,
          envelope.command.type === "ensurePostgres"
            ? { kind: "postgres", version: "17.2" }
            : { kind: "none" },
        );
      }
      // The app is live with an image the agent built.
      const { App, Deployment } = mods().appsSchema;
      const [live] = await db
        .insert(Deployment)
        .values({
          appId: app.id,
          workspaceId: member.workspace.id,
          number: 1,
          trigger: "ci",
          sourceKind: "image",
          sourceImage: "ghcr.io/acme/shop:1",
          image: "dokkr/shop:1",
          status: "live",
        })
        .returning();
      await db
        .update(App)
        .set({ currentDeploymentId: live?.id ?? null, status: "live" })
        .where(drizzle.eq(App.id, app.id));
      const before = (await envOf(app.id)).PGPASSWORD;

      const planned = await plan(member, "app.rotate_database_password", {
        appId: app.id,
      });
      expect(planned.effects.join("\n")).toMatch(
        /Restart app "shop" with its current version/,
      );
      const { result } = await run(member, "app.rotate_database_password", {
        appId: app.id,
      });
      expect(JSON.stringify(result)).not.toContain(before ?? "none");
      const after = await envOf(app.id);
      expect(after.PGPASSWORD).not.toBe(before);
      expect(after.DATABASE_URL).toContain(
        encodeURIComponent(after.PGPASSWORD ?? ""),
      );

      const types = (await queuedCommands(profile.id)).map((row) => row.type);
      expect(types.slice(-2)).toEqual([
        "rotateAppDatabasePassword",
        "rollbackApp",
      ]);
      const claimed = await claim(agentToken);
      expect(
        claimed.find((row) => row.command.type === "rotateAppDatabasePassword")
          ?.command.password,
      ).toBe(after.PGPASSWORD);
      const restart = claimed.find((row) => row.command.type === "rollbackApp");
      expect(
        (restart?.command.env as Record<string, string> | undefined)
          ?.PGPASSWORD,
      ).toBe(after.PGPASSWORD);
      const deployments = await db
        .select()
        .from(Deployment)
        .where(drizzle.eq(Deployment.appId, app.id))
        .orderBy(Deployment.number);
      expect(deployments.at(-1)).toMatchObject({
        trigger: "restart",
        image: "dokkr/shop:1",
        sourceImage: "ghcr.io/acme/shop:1",
      });
    });

    it("shares a database with another app: own role, URL in the env, guards, and an unshare that keeps the data", async () => {
      const { db, drizzle } = t.get();
      const { member, server, profile, agentToken } = await appServerMember();
      const account = await imageApp(member, server.id, "account", {
        database: "shared",
      });
      await settle(agentToken);
      const posts = await imageApp(member, server.id, "posts");
      const share = {
        appId: posts.id,
        fromAppId: account.id,
        role: "soroi_posts",
        envKey: "POSTGRES_URL",
      };

      const planned = await plan(member, "app.share_database", share);
      expect(planned.destructive).toBe(false);
      expect(planned.subject.label).toBe("posts");
      const effects = planned.effects.join("\n");
      expect(effects).toMatch(
        /Create role "soroi_posts" with CONNECT on database "account" of app "account"/,
      );
      expect(effects).toMatch(/Set POSTGRES_URL of app "posts"/);

      const { result } = await run(member, "app.share_database", share);
      expect(result).toMatchObject({
        role: "soroi_posts",
        envKey: "POSTGRES_URL",
      });
      const env = await envOf(posts.id);
      expect(Object.keys(env)).toEqual(["POSTGRES_URL"]);
      const url = new URL(env.POSTGRES_URL ?? "");
      expect(url.username).toBe("soroi_posts");
      expect(url.host).toBe("dokkr-postgres:5432");
      expect(url.pathname).toBe("/account");
      const password = decodeURIComponent(url.password);
      expect(password.length).toBeGreaterThanOrEqual(16);
      // The owning app's own env is untouched.
      expect((await envOf(account.id)).PGUSER).toBe("account");

      const grant = (await claim(agentToken)).find(
        (row) => row.command.type === "grantDatabaseAccess",
      );
      expect(grant?.command).toMatchObject({
        database: "account",
        role: "soroi_posts",
        password,
        allowCreate: false,
      });
      await report(agentToken, grant?.id ?? "", true);
      const { AppDatabaseAccess } = mods().schema;
      const [access] = await db
        .select()
        .from(AppDatabaseAccess)
        .where(drizzle.eq(AppDatabaseAccess.appId, posts.id));
      expect(access?.status).toBe("ready");
      expect(access?.encryptedPassword).not.toContain(password);
      await expectNowhere(member.workspace.id, profile.id, [password]);
      // The app's deploys put Postgres on its network.
      expect(await mods().service.hasSharedDatabase(db, posts.id)).toBe(true);

      const listed = await mods().service.listAppDatabasesForTool(
        db,
        member.workspace.id,
      );
      expect(listed[0]?.accesses).toEqual([
        expect.objectContaining({
          database: "account",
          role: "soroi_posts",
          app: "posts",
          envKey: "POSTGRES_URL",
          status: "ready",
        }),
      ]);
      expect(JSON.stringify(listed)).not.toContain(password);

      // Both apps' Database tabs show the access.
      const viewOf = (appId: string) =>
        mods().service.getAppDatabase(db, {
          workspaceId: member.workspace.id,
          appId,
          userId: member.user.id,
        });
      const usesView = await viewOf(posts.id);
      expect(usesView.sharing).toEqual({
        uses: [
          expect.objectContaining({
            database: "account",
            fromAppId: account.id,
            fromAppName: "account",
            role: "soroi_posts",
            envKey: "POSTGRES_URL",
            status: "ready",
          }),
        ],
        usedBy: [],
      });
      const ownerView = await viewOf(account.id);
      expect(ownerView.sharing).toEqual({
        uses: [],
        usedBy: [
          expect.objectContaining({
            appId: posts.id,
            appName: "posts",
            role: "soroi_posts",
            status: "ready",
          }),
        ],
      });
      expect(JSON.stringify([usesView, ownerView])).not.toContain(password);

      await expect(plan(member, "app.share_database", share)).rejects.toThrow(
        /has access to the database of "account" already/,
      );
      await expect(
        plan(member, "app.share_database", {
          ...share,
          appId: account.id,
        }),
      ).rejects.toThrow(/uses its own database already/);
      const other = await imageApp(member, server.id, "billing");
      await expect(
        plan(member, "app.share_database", {
          ...share,
          appId: other.id,
          role: "account",
        }),
      ).rejects.toThrow(/belongs to another database or app/);
      await expect(
        plan(member, "app.share_database", {
          ...share,
          appId: other.id,
          role: "soroi_posts",
        }),
      ).rejects.toThrow(/belongs to another database or app/);
      await expect(
        plan(member, "app.share_database", {
          ...share,
          appId: other.id,
          role: "billing_reader",
          envKey: "PGHOST",
        }),
      ).rejects.toThrow(/psql/);
      await expect(
        plan(member, "app.remove_database", { appId: account.id }),
      ).rejects.toThrow(/Other apps use this database \(role "soroi_posts"\)/);
      await expect(
        plan(member, "app.delete", { appId: posts.id }),
      ).rejects.toThrow();

      const unshare = { appId: posts.id, fromAppId: account.id };
      const ending = await plan(member, "app.unshare_database", unshare);
      expect(ending.destructive).toBe(true);
      expect(ending.effects.join("\n")).toMatch(
        /goes to its owner "account". No data is deleted/,
      );
      await run(member, "app.unshare_database", unshare);
      expect(Object.keys(await envOf(posts.id))).toEqual([]);
      const revoke = (await claim(agentToken)).find(
        (row) => row.command.type === "revokeDatabaseAccess",
      );
      expect(revoke?.command).toMatchObject({
        database: "account",
        role: "soroi_posts",
      });
      await report(agentToken, revoke?.id ?? "", true);
      const [ended] = await db
        .select()
        .from(AppDatabaseAccess)
        .where(drizzle.eq(AppDatabaseAccess.id, access?.id ?? ""));
      expect(ended).toMatchObject({
        status: "deleted",
        encryptedPassword: null,
      });
      expect(await mods().service.hasSharedDatabase(db, posts.id)).toBe(false);
      await expect(
        plan(member, "app.remove_database", { appId: account.id }),
      ).resolves.toBeTruthy();

      // Shared again without a role name: <app>_<database>. A failed grant shows why.
      await run(member, "app.share_database", {
        appId: posts.id,
        fromAppId: account.id,
      });
      expect(Object.keys(await envOf(posts.id))).toEqual(["DATABASE_URL"]);
      const again = (await claim(agentToken)).find(
        (row) => row.command.type === "grantDatabaseAccess",
      );
      expect(again?.command.role).toBe("posts_account");
      await report(agentToken, again?.id ?? "", false);
      const [failed] = await db
        .select()
        .from(AppDatabaseAccess)
        .where(
          drizzle.and(
            drizzle.eq(AppDatabaseAccess.appId, posts.id),
            drizzle.ne(AppDatabaseAccess.status, "deleted"),
          ),
        );
      expect(failed).toMatchObject({
        role: "posts_account",
        status: "failed",
        statusMessage: "it broke",
      });
    });

    it("removes the database: data deleted, env cleared, backups kept", async () => {
      const { db, drizzle } = t.get();
      const { member, server, profile, agentToken } = await appServerMember();
      const app = await imageApp(member, server.id, "shop", {
        database: "shared",
      });
      for (const envelope of await claim(agentToken)) {
        await report(
          agentToken,
          envelope.id,
          true,
          envelope.command.type === "ensurePostgres"
            ? { kind: "postgres", version: "17.2" }
            : { kind: "none" },
        );
      }
      const planned = await plan(member, "app.remove_database", {
        appId: app.id,
      });
      expect(planned.destructive).toBe(true);
      expect(planned.subject.label).toBe("shop");
      const effects = planned.effects.join("\n");
      expect(effects).toMatch(/Delete database "shop" and all its data/);
      expect(effects).toMatch(/Backups keep the data for 14 days/);

      await run(member, "app.remove_database", { appId: app.id });
      expect(Object.keys(await envOf(app.id))).toEqual([]);
      const drop = (await claim(agentToken)).find(
        (row) => row.command.type === "dropAppDatabase",
      );
      expect(drop?.command).toMatchObject({ database: "shop", role: "shop" });
      await report(agentToken, drop?.id ?? "", true);
      const { AppDatabase } = mods().schema;
      const [row] = await db
        .select()
        .from(AppDatabase)
        .where(drizzle.eq(AppDatabase.appId, app.id));
      expect(row).toMatchObject({ status: "deleted", encryptedPassword: null });
      // The app can go now, and the shared Postgres keeps running.
      await expect(
        plan(member, "app.delete", { appId: app.id }),
      ).resolves.toBeTruthy();
      const instance = await mods().service.listSharedPostgres(
        db,
        member.workspace.id,
      );
      expect(instance[0]?.status).toBe("ready");
      expect(profile.id).toBeTruthy();
    });

    it("removes an empty shared Postgres only: refuses with a database, held back from old agents, row gone on the agent's word", async () => {
      const { db, drizzle } = t.get();
      const { member, server, profile, agentToken } = await appServerMember();
      const app = await imageApp(member, server.id, "shop", {
        database: "shared",
      });
      await settle(agentToken);
      const [instance] = await mods().service.listSharedPostgres(
        db,
        member.workspace.id,
      );
      const instanceId = instance?.id ?? "";
      await expect(
        plan(member, "postgres.remove_instance", { instanceId }),
      ).rejects.toThrow(/still has database "shop". Remove it first/);

      await run(member, "app.remove_database", { appId: app.id });
      await expect(
        plan(member, "postgres.remove_instance", { instanceId }),
      ).rejects.toThrow(/still being deleted/);
      await settle(agentToken);

      const planned = await plan(member, "postgres.remove_instance", {
        instanceId,
      });
      expect(planned.destructive).toBe(true);
      const effects = planned.effects.join("\n");
      expect(effects).toMatch(/delete its data directory/);
      expect(effects).toMatch(
        /backups stay 14 days, then Soroi Deploy deletes them/,
      );
      await run(member, "postgres.remove_instance", { instanceId });
      const { AppPostgres } = mods().schema;
      const [removing] = await db
        .select()
        .from(AppPostgres)
        .where(drizzle.eq(AppPostgres.id, instanceId));
      expect(removing?.status).toBe("removing");
      await expect(
        plan(member, "app.add_database", { appId: app.id }),
      ).rejects.toThrow(/being removed/);

      // A protocol 4 agent cannot parse the command, so it waits.
      expect(await claim(agentToken, 4)).toEqual([]);
      const [removal] = await claim(agentToken, HOST_PROTOCOL_VERSION);
      expect(removal?.command).toEqual({ type: "removePostgres", instanceId });
      await report(agentToken, removal?.id ?? "", true);
      const left = await db
        .select()
        .from(AppPostgres)
        .where(drizzle.eq(AppPostgres.id, instanceId));
      expect(left).toEqual([]);
      const { BackupAccount } =
        await import("~/features/backup-boxes/server/schema");
      const [account] = await db
        .select()
        .from(BackupAccount)
        .where(drizzle.eq(BackupAccount.appServerId, profile.id));
      expect(account?.purgeAfter?.getTime()).toBeGreaterThan(
        Date.now() + 13 * 86_400_000,
      );

      // A new database starts a new instance that takes the account back with a repository of its own.
      await run(member, "app.add_database", { appId: app.id });
      const [again] = await db
        .select()
        .from(AppPostgres)
        .where(drizzle.eq(AppPostgres.appServerId, profile.id));
      expect(again?.backupAccountId).toBe(account?.id);
      expect(again?.backupRepoPath).toMatch(/^\/postgres-\d{8}T\d{4}$/);
      const [kept] = await db
        .select()
        .from(BackupAccount)
        .where(drizzle.eq(BackupAccount.id, account?.id ?? ""));
      expect(kept?.purgeAfter).toBeNull();
    });

    it("keeps an instance whose removal failed and shows why", async () => {
      const { db, drizzle } = t.get();
      const { member, server, agentToken } = await appServerMember();
      const app = await imageApp(member, server.id, "blog", {
        database: "shared",
      });
      await settle(agentToken);
      await run(member, "app.remove_database", { appId: app.id });
      await settle(agentToken);
      const [instance] = await mods().service.listSharedPostgres(
        db,
        member.workspace.id,
      );
      const instanceId = instance?.id ?? "";
      await run(member, "postgres.remove_instance", { instanceId });
      const [removal] = await claim(agentToken, HOST_PROTOCOL_VERSION);
      await report(agentToken, removal?.id ?? "", false);
      const { AppPostgres } = mods().schema;
      const [row] = await db
        .select()
        .from(AppPostgres)
        .where(drizzle.eq(AppPostgres.id, instanceId));
      expect(row).toMatchObject({
        status: "failed",
        statusMessage: "it broke",
      });
      await expect(
        plan(member, "postgres.remove_instance", { instanceId }),
      ).resolves.toBeTruthy();
    });

    it("restores a copy, copies one database out and drops the copy", async () => {
      const { db, drizzle } = t.get();
      const { member, server, profile, agentToken } = await appServerMember();
      const app = await imageApp(member, server.id, "shop", {
        database: "shared",
      });
      for (const envelope of await claim(agentToken)) {
        await report(
          agentToken,
          envelope.id,
          true,
          envelope.command.type === "ensurePostgres"
            ? { kind: "postgres", version: "17.2" }
            : { kind: "none" },
        );
      }
      const [instance] = await mods().service.listSharedPostgres(
        db,
        member.workspace.id,
      );
      const instanceId = instance?.id ?? "";

      await expect(
        plan(member, "postgres.restore_copy", { instanceId }),
      ).rejects.toThrow(/no backup yet/);

      // A new instance has archived nothing and has no backup list yet. Its heartbeat still works.
      await poll(agentToken, 2, {
        up: true,
        version: "17.2",
        memoryBytes: 1e8,
        memoryLimitBytes: 512 * 2 ** 20,
        connections: 0,
        maxConnections: 100,
        databases: [],
        lastArchivedAt: null,
        lastFailedArchiveAt: null,
        lastBackup: null,
        restoreRunning: false,
      });

      // A heartbeat brings the backup list.
      const now = Date.now();
      const info = [
        {
          name: "main",
          status: { code: 0, message: "ok" },
          backup: [
            {
              label: "20261029-020000F",
              type: "full",
              timestamp: {
                start: now / 1000 - 90_000,
                stop: now / 1000 - 86_000,
              },
              archive: {
                start: "000000010000000000000002",
                stop: "000000010000000000000003",
              },
            },
          ],
        },
      ];
      await poll(agentToken, 2, {
        up: true,
        version: "17.2",
        memoryBytes: 1e8,
        memoryLimitBytes: 512 * 2 ** 20,
        connections: 2,
        maxConnections: 100,
        databases: [{ name: "shop", sizeBytes: 9_000_000, connections: 2 }],
        lastArchivedAt: new Date(now - 60_000).toISOString(),
        lastFailedArchiveAt: null,
        lastBackup: null,
        backupInfo: info,
        restoreRunning: false,
      });
      const detail = await mods().service.getSharedPostgres(
        db,
        member.workspace.id,
        instanceId,
      );
      expect(detail.backups.map((row) => row.label)).toEqual([
        "20261029-020000F",
      ]);
      expect(detail.recoverableWindow?.latest).toBe(
        new Date(now - 60_000).toISOString(),
      );
      expect(detail.databases[0]).toMatchObject({
        name: "shop",
        sizeBytes: 9_000_000,
        connections: 2,
      });
      // The raw backup list is not kept in the heartbeat metrics.
      const { AppServer } = mods().appsSchema;
      const [stored] = await db
        .select()
        .from(AppServer)
        .where(drizzle.eq(AppServer.id, profile.id));
      expect(stored?.latestMetrics?.postgres).not.toHaveProperty("backupInfo");

      await expect(
        plan(member, "postgres.copy_database_from_restore", {
          instanceId,
          database: "shop",
        }),
      ).rejects.toThrow(/Restore a copy first/);

      const targetTime = new Date(now - 30 * 60_000).toISOString();
      const restorePlan = await plan(member, "postgres.restore_copy", {
        instanceId,
        targetTime,
      });
      expect(restorePlan.destructive).toBe(false);
      expect(restorePlan.effects.join("\n")).toMatch(
        /live databases and the apps keep running/,
      );
      const { result: restored } = await run(member, "postgres.restore_copy", {
        instanceId,
        targetTime,
      });
      await expect(
        plan(member, "postgres.restore_copy", { instanceId }),
      ).rejects.toThrow(/on its way/);
      await expect(
        plan(member, "postgres.drop_restore", { instanceId }),
      ).rejects.toThrow(/still restoring/);

      const restoreCommand = (await claim(agentToken)).find(
        (row) => row.command.type === "restorePostgresCopy",
      );
      expect(restoreCommand?.command).toMatchObject({
        restoreId: restored.restoreId,
        memoryMb: 256,
        target: { type: "time", time: targetTime },
      });
      await report(agentToken, restoreCommand?.id ?? "", true, {
        kind: "postgresRestore",
        restoredBackup: "20261029-020000F",
        databases: [{ name: "shop", sizeBytes: 8_000_000 }],
      });

      const day = targetTime.slice(0, 10).replaceAll("-", "");
      const copyPlan = await plan(
        member,
        "postgres.copy_database_from_restore",
        { instanceId, database: "shop" },
      );
      expect(copyPlan.summary).toBe(
        `Copy "shop" from the restored copy into "shop_restored_${day}"`,
      );
      const { result: copied } = await run(
        member,
        "postgres.copy_database_from_restore",
        { instanceId, database: "shop" },
      );
      const copyCommand = (await claim(agentToken)).find(
        (row) => row.command.type === "copyDatabaseFromRestore",
      );
      expect(copyCommand?.command).toMatchObject({
        source: "shop",
        database: `shop_restored_${day}`,
        owner: "shop",
      });
      await report(agentToken, copyCommand?.id ?? "", true, {
        kind: "postgresCopy",
        sizeBytes: 7_000_000,
      });
      const view = await mods().service.getAppDatabase(db, {
        workspaceId: member.workspace.id,
        appId: app.id,
        userId: member.user.id,
      });
      expect(view.copies).toMatchObject([
        {
          id: copied.databaseId,
          name: `shop_restored_${day}`,
          status: "ready",
          copiedFrom: "shop",
        },
      ]);
      await expect(
        plan(member, "postgres.copy_database_from_restore", {
          instanceId,
          database: "nope",
        }),
      ).rejects.toThrow(/has no database "nope"/);

      await run(member, "postgres.drop_restore", { instanceId });
      const drop = (await claim(agentToken)).find(
        (row) => row.command.type === "dropPostgresRestore",
      );
      await report(agentToken, drop?.id ?? "", true);
      const after = await mods().service.getSharedPostgres(
        db,
        member.workspace.id,
        instanceId,
      );
      expect(after.restore).toMatchObject({ status: "dropped", open: false });
      // The copy stays after the drop. Removing it keeps the app's own database and role.
      await run(member, "app.remove_database", {
        appId: app.id,
        database: `shop_restored_${day}`,
      });
      const dropCopy = (await claim(agentToken)).find(
        (row) => row.command.type === "dropAppDatabase",
      );
      expect(dropCopy?.command).toMatchObject({
        database: `shop_restored_${day}`,
        role: null,
      });
      expect((await envOf(app.id)).PGDATABASE).toBe("shop");
    });

    it("resets the backup access: new sub-account password, new key version, all sealed", async () => {
      const { db, drizzle } = t.get();
      const { member, server, profile, agentToken } = await appServerMember();
      const app = await imageApp(member, server.id, "keys");
      const { result } = await run(member, "app.add_database", {
        appId: app.id,
      });
      const instanceId = String(result.instanceId);
      await settle(agentToken);
      const before = await backupAccountOf(profile.id);

      const planned = await plan(member, "postgres.reset_backup_access", {
        instanceId,
      });
      expect(planned.paid).toBe(false);
      expect(planned.effects.join("\n")).toMatch(/new password/);
      expect(planned.effects.join("\n")).toMatch(/new key/);
      await run(member, "postgres.reset_backup_access", { instanceId });

      const after = await backupAccountOf(profile.id);
      expect(after.account.id).toBe(before.account.id);
      expect(after.target.credentialVersion).toBe(2);
      expect(after.target.password).not.toBe(before.target.password);
      expect(after.target.password).toBe(
        t.state.fake.state.storageBoxSubaccountPasswords[
          after.account.hetznerSubaccountId
        ],
      );
      const claimed = await settle(agentToken);
      expect(claimed.map((row) => row.command.type)).toEqual([
        "ensurePostgres",
      ]);
      expect(claimed[0]?.command).toMatchObject({
        backup: {
          type: "sftp",
          user: before.account.username,
          password: after.target.password,
          credentialVersion: 2,
        },
      });
      const [instance] = await db
        .select()
        .from(mods().schema.AppPostgres)
        .where(drizzle.eq(mods().schema.AppPostgres.id, instanceId));
      await expectNowhere(member.workspace.id, profile.id, [
        before.target.password,
        after.target.password,
        box.decrypt(instance?.encryptedBackupCipherPass ?? ""),
      ]);
    });

    it("moves a Postgres without backups to Soroi Deploy's backup storage: new account, new repository, fresh full backup", async () => {
      const { db, drizzle } = t.get();
      const { AppPostgres } = mods().schema;
      const { member, server, profile, agentToken } = await appServerMember();
      const app = await imageApp(member, server.id, "moved");
      await setBoxOpen(false);
      try {
        const planned = await plan(member, "app.add_database", {
          appId: app.id,
        });
        const addEffects = planned.effects.join("\n");
        expect(addEffects).toMatch(
          /locked backup bucket\. Each copy is kept 30 days/,
        );
        expect(addEffects).not.toMatch(/point-in-time restore/);
        const { result } = await run(member, "app.add_database", {
          appId: app.id,
        });
        const instanceId = String(result.instanceId);
        const claimed = await settle(agentToken);
        expect(claimed[0]?.command).toMatchObject({ backup: null });
        await expect(
          plan(member, "postgres.reset_backup_access", { instanceId }),
        ).rejects.toThrow(/no backup storage free/);
        // A stale backup list from an old repository must not survive the move.
        await db
          .update(AppPostgres)
          .set({ backups: [], lastArchivedAt: new Date() })
          .where(drizzle.eq(AppPostgres.id, instanceId));

        await setBoxOpen(true);
        const move = await plan(member, "postgres.reset_backup_access", {
          instanceId,
        });
        expect(move.summary).toMatch(/Move the backups/);
        const effects = move.effects.join("\n");
        expect(effects).toMatch(/fresh full backup/);
        expect(effects).toMatch(/Object Storage are no longer used/);
        await run(member, "postgres.reset_backup_access", { instanceId });

        const { account, target } = await backupAccountOf(profile.id);
        const [moved] = await db
          .select()
          .from(AppPostgres)
          .where(drizzle.eq(AppPostgres.id, instanceId));
        expect(moved).toMatchObject({
          backupAccountId: account.id,
          backupRepoPath: "/postgres",
          lastArchivedAt: null,
        });
        const ensured = await settle(agentToken);
        expect(ensured[0]?.command).toMatchObject({
          type: "ensurePostgres",
          backup: {
            type: "sftp",
            user: account.username,
            credentialVersion: 1,
          },
        });
        await expectNowhere(member.workspace.id, profile.id, [target.password]);
      } finally {
        await setBoxOpen(true);
      }
    });

    it("copies every database to the locked bucket each night: sealed URLs, results, once a night", async () => {
      const { db, drizzle } = t.get();
      const { member, server, profile, agentToken } = await appServerMember();
      await imageApp(member, server.id, "shop", { database: "shared" });
      for (const envelope of await claim(agentToken)) {
        await report(
          agentToken,
          envelope.id,
          true,
          envelope.command.type === "ensurePostgres"
            ? { kind: "postgres", version: "17.2" }
            : { kind: "none" },
        );
      }
      const offsite = await import("~/features/offsite-backups/server/service");
      const { OffsiteCopy } =
        await import("~/features/offsite-backups/server/schema");
      const instanceId = String(
        (await mods().service.findSharedPostgresId(db, profile.id)) ?? "",
      );
      const config = {
        s3: {
          endpoint: "https://fsn1.your-objectstorage.com",
          region: "fsn1",
          accessKey: "AKTEST",
          secretKey: "offsite-secret-key-marker",
          uriStyle: "host" as const,
        },
        bucket: "dokkr-test-backups",
        passphrase: "offsite-passphrase-marker-0123456789",
      };
      const copiesOf = () =>
        db
          .select()
          .from(OffsiteCopy)
          .where(drizzle.eq(OffsiteCopy.instanceId, instanceId))
          .orderBy(OffsiteCopy.createdAt);
      const night = (iso: string) => ({
        config,
        now: new Date(iso),
        box,
        instanceIds: [instanceId],
      });
      try {
        expect(
          await offsite.queueNightlyCopies(db, night("2030-01-15T01:30:00Z")),
        ).toBe(1);
        expect(await copiesOf()).toEqual([
          expect.objectContaining({
            databaseName: "shop",
            status: "queued",
            objectKey: `postgres/${profile.id}/shop/2030-01-15T0130.dump.gpg`,
          }),
        ]);
        // Stored sealed: the queue holds neither the signed URL nor the passphrase.
        const stored = (await queuedCommands(profile.id)).filter(
          (row) => row.type === "uploadPostgresDumps",
        );
        expect(stored).toHaveLength(1);
        const payload = JSON.stringify(stored[0]?.payload);
        expect(payload).not.toContain("X-Amz-Signature");
        expect(payload).not.toContain(config.passphrase);
        await expectNowhere(member.workspace.id, profile.id, [
          config.passphrase,
          config.s3.secretKey,
        ]);

        // An agent on an older host protocol gets nothing, so it waits.
        expect(
          (await claim(agentToken, 5)).map((envelope) => envelope.command.type),
        ).not.toContain("uploadPostgresDumps");
        const [envelope] = (
          await claim(agentToken, HOST_PROTOCOL_VERSION)
        ).filter((entry) => entry.command.type === "uploadPostgresDumps");
        if (!envelope) throw new Error("No upload command.");
        expect(envelope.command).toMatchObject({
          passphrase: config.passphrase,
          dumps: [
            {
              database: "shop",
              url: expect.stringContaining("X-Amz-Signature=") as string,
            },
          ],
        });

        // A second run the same night queues nothing.
        expect(
          await offsite.queueNightlyCopies(db, night("2030-01-15T04:00:00Z")),
        ).toBe(0);

        await report(agentToken, envelope.id, true, {
          kind: "postgresDumps",
          dumps: [{ database: "shop", ok: true, sizeBytes: 4096, error: null }],
        });
        expect(await copiesOf()).toEqual([
          expect.objectContaining({ status: "uploaded", sizeBytes: 4096 }),
        ]);
        expect(
          await offsite.latestCopies(db, {
            workspaceId: member.workspace.id,
            instanceId,
            now: new Date("2030-01-15T05:00:00Z"),
          }),
        ).toEqual([
          expect.objectContaining({
            database: "shop",
            lastStatus: "uploaded",
            sizeBytes: 4096,
            copiesKept: 1,
          }),
        ]);

        // The next night queues again. A server that never answers fails the copy after 8 hours.
        expect(
          await offsite.queueNightlyCopies(db, night("2030-01-16T01:15:00Z")),
        ).toBe(1);
        await offsite.failStaleCopies(db, new Date("2030-01-16T10:00:00Z"));
        expect((await copiesOf()).at(-1)).toMatchObject({
          status: "failed",
          error: "The server did not answer. Is it running?",
        });
        const { listAppDatabasesTool } =
          await import("~/features/app-databases/server/mcp-tools");
        const listed = await listAppDatabasesTool.run(t.mcpContext(member), {});
        expect(listed.data).toMatchObject([
          {
            databases: [
              {
                name: "shop",
                lockedCopy: {
                  lastStatus: "failed",
                  lastAt: new Date("2030-01-16T01:15:00Z"),
                  lastError: "The server did not answer. Is it running?",
                  sizeBytes: 4096,
                },
              },
            ],
          },
        ]);
      } finally {
        await db
          .delete(OffsiteCopy)
          .where(drizzle.eq(OffsiteCopy.instanceId, instanceId));
      }
    });

    it("queues the weekly full and daily diff backups, once", async () => {
      const { db, drizzle } = t.get();
      const { member, server, profile, agentToken } = await appServerMember();
      await imageApp(member, server.id, "shop", { database: "shared" });
      for (const envelope of await claim(agentToken)) {
        await report(
          agentToken,
          envelope.id,
          true,
          envelope.command.type === "ensurePostgres"
            ? { kind: "postgres", version: "17.2" }
            : { kind: "none" },
        );
      }
      const { AppPostgres } = mods().schema;
      const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString();
      await db
        .update(AppPostgres)
        .set({
          backups: [
            {
              label: "20261028-020000F",
              type: "full",
              startedAt: twoDaysAgo,
              stoppedAt: twoDaysAgo,
              sizeBytes: 1,
              deltaBytes: 1,
              repoSizeBytes: 1,
              repoDeltaBytes: 1,
              walStart: "1",
              walStop: "2",
              prior: null,
              error: false,
            },
          ],
        })
        .where(drizzle.eq(AppPostgres.appServerId, profile.id));
      await mods().service.queueDueBackups(db, new Date(), box);
      await mods().service.queueDueBackups(db, new Date(), box);
      const backups = (await queuedCommands(profile.id)).filter(
        (row) => row.type === "backupPostgres",
      );
      expect(backups).toHaveLength(1);
      expect(backups[0]?.payload).toMatchObject({ backupType: "diff" });
    });

    it("sets up a project with a shared database in one approval, the database before the first deploy", async () => {
      const { db, drizzle, cloud, provider } = t.get();
      const member = await t.createMember();
      const key = await provider.createSshKey({
        name: `key-${member.user.id}`,
        publicKey: `ssh-ed25519 AAAA${member.user.id}`,
      });
      await cloud.recordResource(db, {
        workspaceId: member.workspace.id,
        projectId: t.state.projectId,
        kind: "ssh_key",
        data: key,
        name: "laptop",
      });
      const { GitConnection, AppServer, App } = mods().appsSchema;
      const [connection] = await db
        .insert(GitConnection)
        .values({
          workspaceId: member.workspace.id,
          provider: "github",
          externalId: INSTALLATION,
          accountLogin: "acme",
        })
        .returning();
      if (!connection) throw new Error("No connection.");

      const input = {
        name: "pilot-shop",
        database: "shared",
        app: { connectionId: connection.id, repo: "acme/shop" },
      };
      const planned = await plan(member, "project.setup", input);
      expect(planned.steps?.map((step) => step.operation)).toEqual([
        "server.create",
        "app.create",
        "app.add_database",
        "app.deploy",
      ]);
      expect(planned.steps?.[2]?.cost.monthlyCents).toBe(0);
      expect(planned.cost.monthlyCents).toBe(
        planned.steps?.[0]?.cost.monthlyCents,
      );
      expect(planned.effects.join("\n")).toMatch(/Set DATABASE_URL/);

      const { operations } = t.get();
      const approved = await operations.approvePlan(db, {
        planId: planned.id,
        workspace: member.workspace,
        user: member.user,
      });
      expect(approved.ok).toBe(true);
      const executed = await operations.executePlan(
        db,
        {
          planId: planned.id,
          workspace: member.workspace,
          actor: member.actor,
        },
        mods().deps,
      );
      if (!executed.ok) throw new Error(executed.message);

      const [app] = await db
        .select()
        .from(App)
        .where(
          drizzle.and(
            drizzle.eq(App.workspaceId, member.workspace.id),
            drizzle.eq(App.name, "pilot-shop"),
          ),
        );
      if (!app?.appServerId) throw new Error("No app.");
      const [profile] = await db
        .select()
        .from(AppServer)
        .where(drizzle.eq(AppServer.id, app.appServerId));
      expect(profile).toBeTruthy();
      const commands = await queuedCommands(app.appServerId);
      expect(commands.map((row) => row.type)).toEqual([
        "ensurePostgres",
        "createAppDatabase",
        "deployApp",
      ]);
      const deploy = commands[2];
      const env = JSON.parse(
        box.decrypt(String(deploy?.payload["encrypted:env"])),
      ) as Record<string, string>;
      expect(env.DATABASE_URL).toMatch(
        /^postgresql:\/\/pilot_shop:.+@dokkr-postgres:5432\/pilot_shop$/,
      );
      const steps = (
        executed.result as { steps: { key: string; result: unknown }[] }
      ).steps;
      expect(JSON.stringify(steps)).not.toContain(env.PGPASSWORD ?? "none");
    });
  },
);
