import { generateKeyPairSync, randomUUID } from "node:crypto";
import type { GitProviders } from "~/features/apps/server/git-providers";
import type { OperationsDeps } from "~/features/operations/server/service";
import { beforeAll, describe, expect, it } from "vitest";
import { HOST_PROTOCOL_VERSION } from "~/features/apps/host-protocol";
import { useBackupBoxProject } from "~/features/backup-boxes/server/backup-box-test-project";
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
  "moving an app to another server (database)",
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
      const moveFiles = await import("~/features/apps/server/move-files");
      const appMove = await import("~/features/apps/server/app-move");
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
        registry: deps.registry,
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
        moveFiles,
        appMove,
        loaded,
      };
    }

    function mods() {
      if (!m) throw new Error("Not loaded.");
      return m;
    }

    beforeAll(async () => {
      m = await load();
      await backups.addBox("pg-app-move");
    });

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
        ip: "unknown",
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
        ip: "unknown",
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

    // A second app server of the same member.
    async function addAppServer(member: Member, name: string) {
      const { db } = t.get();
      const server = await t.createServer(
        member,
        `${name}-${member.user.id.slice(0, 6)}`,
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
        ip: "203.0.113.2",
      });
      const agentToken = (booted.body as { agentToken: string }).agentToken;
      // The first heartbeat marks the server ready.
      await poll(agentToken, HOST_PROTOCOL_VERSION);
      return { server, profile, agentToken };
    }

    function outputOf(type: string) {
      switch (type) {
        case "ensurePostgres":
          return { kind: "postgres", version: "17.2" };
        case "exportAppData":
        case "importAppData":
          return { kind: "appData", databaseBytes: 10, volumeBytes: 20 };
        case "deployApp":
          return { kind: "deploy", image: "dokkr/app:built", durationMs: 1 };
        default:
          return { kind: "none" };
      }
    }

    // Claims what the server has and reports each command. `fail` names a type that fails.
    async function answer(agentToken: string, fail?: string) {
      const claimed = await claim(agentToken);
      for (const envelope of claimed) {
        const failed = envelope.command.type === fail;
        await report(
          agentToken,
          envelope.id,
          !failed,
          failed ? { kind: "none" } : outputOf(envelope.command.type),
        );
      }
      return claimed;
    }

    function types(envelopes: Envelope[]) {
      return envelopes.map((envelope) => envelope.command.type);
    }

    // A live or failed deploy also queues an image prune for its server.
    function withoutPrunes(envelopes: Envelope[]) {
      return envelopes.filter(
        (envelope) => envelope.command.type !== "pruneImages",
      );
    }

    async function moveOf(appId: string) {
      const { db, drizzle } = t.get();
      const { AppMove } = mods().appsSchema;
      const [row] = await db
        .select()
        .from(AppMove)
        .where(drizzle.eq(AppMove.appId, appId))
        .orderBy(drizzle.desc(AppMove.createdAt))
        .limit(1);
      if (!row) throw new Error("No move.");
      return row;
    }

    async function appRow(appId: string) {
      const { db, drizzle } = t.get();
      const { App } = mods().appsSchema;
      const [row] = await db
        .select()
        .from(App)
        .where(drizzle.eq(App.id, appId));
      if (!row) throw new Error("No app.");
      return row;
    }

    function store() {
      return { ...mods().moveFiles.defaultMoveFileStore(), reserveBytes: 0 };
    }

    function bodyOf(text: string) {
      return new Response(text).body;
    }

    // An image app with a shared database, a persistent folder and a domain, live on its server.
    async function liveApp(name: string) {
      const source = await appServerMember();
      const target = await addAppServer(source.member, "apps-2");
      const app = await imageApp(source.member, source.server.id, name, {
        database: "shared",
        dataPath: "/app/data",
        source: { kind: "image", image: `ghcr.io/acme/${name}:1` },
      });
      await answer(source.agentToken);
      const domain = `${name}-${randomUUID().slice(0, 8)}.example.com`;
      await run(source.member, "app.add_domain", {
        appId: app.id,
        domain,
        dns: "external",
      });
      await answer(source.agentToken);
      expect((await appRow(app.id)).status).toBe("live");
      return { source, target, app, domain, member: source.member };
    }

    it("moves an app with its database, folder and domain, then removes it and the empty Postgres from the old server", async () => {
      const { db, drizzle } = t.get();
      const { source, target, app, domain, member } = await liveApp("shop");
      const before = await envOf(app.id);

      const planned = await plan(member, "app.move", {
        appId: app.id,
        serverId: target.server.id,
      });
      expect(planned.destructive).toBe(true);
      expect(planned.cost.monthlyCents).toBe(0);
      expect(planned.subject.label).toBe("shop");
      const effects = planned.effects.join("\n");
      expect(effects).toContain(
        `from server "${source.server.name}" (${source.server.data.ipv4}) to server "${target.server.name}" (${target.server.data.ipv4})`,
      );
      expect(effects).toMatch(/It is down for a few minutes, until it runs on/);
      expect(effects).toMatch(
        /Copy database "shop" and the folder \/app\/data/,
      );
      expect(effects).toMatch(/new password in DATABASE_URL/);
      expect(effects).toContain(
        `${domain} uses your own DNS: point its A record at ${target.server.data.ipv4}`,
      );
      expect(effects).toMatch(/its shared Postgres, which nothing else uses/);
      expect(effects).not.toMatch(/Hetzner/i);

      await run(member, "app.move", {
        appId: app.id,
        serverId: target.server.id,
      });
      expect((await moveOf(app.id)).phase).toBe("prepare_target");
      // Other changes wait for the move.
      await expect(
        plan(member, "app.deploy", { appId: app.id }),
      ).rejects.toThrow(/is moving to another server/);

      expect(types(await answer(target.agentToken))).toEqual([
        "ensurePostgres",
        "createAppDatabase",
      ]);
      expect((await moveOf(app.id)).phase).toBe("stop_source");
      expect(types(await answer(source.agentToken))).toEqual(["stopApp"]);

      const exported = await claim(source.agentToken);
      expect(exported.map((row) => row.command)).toEqual([
        expect.objectContaining({
          type: "exportAppData",
          appSlug: "shop",
          database: "shop",
          volume: true,
        }),
      ]);
      const exportCommand: Record<string, unknown> = exported[0]?.command ?? {};
      const uploadToken = String(exportCommand.transferToken);
      const passphrase = String(exportCommand.passphrase);
      const move = await moveOf(app.id);
      const { receiveMoveFile, openMoveFile } = mods().moveFiles;
      const upload = (authorization: string, transferToken: string) =>
        receiveMoveFile(
          db,
          {
            authorization: `Bearer ${authorization}`,
            transferToken,
            moveId: move.id,
            kind: "database",
            contentLength: "5",
            body: bodyOf("hello"),
          },
          store(),
        );
      expect((await upload(target.agentToken, uploadToken)).status).toBe(404);
      expect(
        (await upload(source.agentToken, "omv_wrong-token-0123456789abcdef"))
          .status,
      ).toBe(404);
      expect(await upload(source.agentToken, uploadToken)).toEqual({
        status: 200,
        body: { ok: true, sizeBytes: 5 },
      });
      await report(
        source.agentToken,
        exported[0]?.id ?? "",
        true,
        outputOf("exportAppData"),
      );

      const imported = await claim(target.agentToken);
      expect(imported.map((row) => row.command)).toEqual([
        expect.objectContaining({
          type: "importAppData",
          database: { name: "shop", owner: "shop" },
          volume: true,
          passphrase,
        }),
      ]);
      const downloadToken = String(imported[0]?.command.transferToken);
      const download = (authorization: string, transferToken: string) =>
        openMoveFile(
          db,
          {
            authorization: `Bearer ${authorization}`,
            transferToken,
            moveId: move.id,
            kind: "database",
          },
          store(),
        );
      expect(await download(source.agentToken, downloadToken)).toBeNull();
      expect(await download(target.agentToken, uploadToken)).toBeNull();
      const file = await download(target.agentToken, downloadToken);
      expect(file?.size).toBe(5);
      expect(await new Response(file?.body).text()).toBe("hello");
      await report(
        target.agentToken,
        imported[0]?.id ?? "",
        true,
        outputOf("importAppData"),
      );

      // The app now belongs to the new server, with the new database's credentials.
      expect(await moveOf(app.id)).toMatchObject({
        phase: "deploy",
        databaseBytes: 10,
        volumeBytes: 20,
      });
      const moved = await appRow(app.id);
      expect(moved.appServerId).toBe(target.profile.id);
      expect(moved.serverResourceId).toBe(target.server.id);
      const after = await envOf(app.id);
      expect(after.PGDATABASE).toBe("shop");
      expect(after.PGPASSWORD).not.toBe(before.PGPASSWORD);

      const deployed = await claim(target.agentToken);
      expect(deployed.map((row) => row.command)).toEqual([
        expect.objectContaining({
          type: "deployApp",
          source: expect.objectContaining({
            kind: "image",
            image: "ghcr.io/acme/shop:1",
          }) as unknown,
          env: expect.objectContaining({
            PGPASSWORD: after.PGPASSWORD,
          }) as unknown,
        }),
      ]);
      await report(
        target.agentToken,
        deployed[0]?.id ?? "",
        true,
        outputOf("deployApp"),
      );

      expect((await moveOf(app.id)).phase).toBe("switch");
      const targetRoutes = await claim(target.agentToken);
      expect(withoutPrunes(targetRoutes).map((row) => row.command)).toEqual([
        {
          type: "applyRoutes",
          routes: [{ domain, appSlug: "shop", port: 3000 }],
        },
      ]);
      const sourceRoutes = await claim(source.agentToken);
      expect(sourceRoutes.map((row) => row.command)).toEqual([
        { type: "applyRoutes", routes: [] },
      ]);
      for (const row of targetRoutes)
        await report(target.agentToken, row.id, true);
      for (const row of sourceRoutes)
        await report(source.agentToken, row.id, true);

      expect(await moveOf(app.id)).toMatchObject({ phase: "cleanup" });
      expect((await moveOf(app.id)).switchedAt).not.toBeNull();
      const { AppDomain } = mods().appsSchema;
      const [domainRow] = await db
        .select()
        .from(AppDomain)
        .where(drizzle.eq(AppDomain.appId, app.id));
      expect(domainRow?.status).toBe("pending_dns");
      // The relay keeps nothing once the domains moved.
      expect(await download(target.agentToken, downloadToken)).toBeNull();

      const cleanup = await claim(source.agentToken);
      expect(cleanup.map((row) => row.command)).toEqual([
        { type: "removeApp", appSlug: "shop" },
        { type: "removeAppData", appSlug: "shop" },
        expect.objectContaining({
          type: "dropAppDatabase",
          database: "shop",
          role: "shop",
        }),
        expect.objectContaining({ type: "removePostgres" }),
      ]);
      for (const row of cleanup) await report(source.agentToken, row.id, true);

      expect(await moveOf(app.id)).toMatchObject({
        status: "done",
        encryptedPassphrase: null,
        uploadTokenHash: null,
      });
      const { AppPostgres, AppDatabase } = mods().schema;
      expect(
        await db
          .select()
          .from(AppPostgres)
          .where(drizzle.eq(AppPostgres.appServerId, source.profile.id)),
      ).toEqual([]);
      const [own] = await db
        .select()
        .from(AppDatabase)
        .where(drizzle.eq(AppDatabase.appId, app.id));
      expect(own).toMatchObject({ status: "ready", name: "shop" });
      await expectNowhere(member.workspace.id, source.profile.id, [
        uploadToken,
        passphrase,
        String(after.PGPASSWORD),
      ]);
      await expectNowhere(member.workspace.id, target.profile.id, [
        downloadToken,
        passphrase,
        String(after.PGPASSWORD),
      ]);
      // Changes work again, on the new server.
      await expect(
        plan(member, "app.deploy", { appId: app.id }),
      ).resolves.toBeTruthy();
    });

    it("starts the app on the old server again when the copy fails, and removes what it made on the new one", async () => {
      const { db, drizzle } = t.get();
      const { source, target, app, member } = await liveApp("blog");
      const before = await envOf(app.id);
      await run(member, "app.move", {
        appId: app.id,
        serverId: target.server.id,
      });
      await answer(target.agentToken);
      await answer(source.agentToken);
      await answer(source.agentToken);
      expect(types(await answer(target.agentToken, "importAppData"))).toEqual([
        "importAppData",
      ]);

      expect(await moveOf(app.id)).toMatchObject({
        status: "rolling_back",
        phase: "rollback",
      });
      expect((await moveOf(app.id)).error).toMatch(
        /Restoring the data on the new server failed: it broke/,
      );
      expect((await appRow(app.id)).appServerId).toBe(source.profile.id);
      expect(await envOf(app.id)).toEqual(before);
      // The new server loses the folder, the database and the Postgres the move started.
      expect(types(await answer(target.agentToken))).toEqual([
        "removeAppData",
        "dropAppDatabase",
        "removePostgres",
      ]);
      expect(types(await answer(source.agentToken))).toEqual(["restartApp"]);
      expect(await moveOf(app.id)).toMatchObject({ status: "rolled_back" });
      expect((await appRow(app.id)).status).toBe("live");
      const { AppPostgres } = mods().schema;
      expect(
        await db
          .select()
          .from(AppPostgres)
          .where(drizzle.eq(AppPostgres.appServerId, target.profile.id)),
      ).toEqual([]);
      // A new move may start.
      await expect(
        plan(member, "app.move", { appId: app.id, serverId: target.server.id }),
      ).resolves.toBeTruthy();
    });

    it("rolls back a deploy that fails on the new server: old server, old env and old version again", async () => {
      const { source, target, app, member } = await liveApp("wiki");
      const before = await envOf(app.id);
      const live = (await appRow(app.id)).currentDeploymentId;
      await run(member, "app.move", {
        appId: app.id,
        serverId: target.server.id,
      });
      await answer(target.agentToken);
      await answer(source.agentToken);
      await answer(source.agentToken);
      await answer(target.agentToken);
      expect((await appRow(app.id)).appServerId).toBe(target.profile.id);
      expect(types(await answer(target.agentToken, "deployApp"))).toEqual([
        "deployApp",
      ]);

      const app2 = await appRow(app.id);
      expect(app2.appServerId).toBe(source.profile.id);
      expect(app2.currentDeploymentId).toBe(live);
      expect(await envOf(app.id)).toEqual(before);
      expect(types(withoutPrunes(await answer(target.agentToken)))).toEqual([
        "removeApp",
        "removeAppData",
        "dropAppDatabase",
        "removePostgres",
      ]);
      expect(types(await answer(source.agentToken))).toEqual(["restartApp"]);
      expect(await moveOf(app.id)).toMatchObject({ status: "rolled_back" });
    });

    it("moves an app without data while it keeps serving, points Soroi Deploy's DNS records at the new server, and retries a cleanup that failed", async () => {
      const { db, cloud } = t.get();
      const source = await appServerMember();
      const target = await addAppServer(source.member, "apps-3");
      const { member } = source;
      const app = await imageApp(member, source.server.id, "site", {
        source: { kind: "image", image: "ghcr.io/acme/site:2" },
      });
      await answer(source.agentToken);
      const zone = `move-${Date.now().toString(36)}.com`;
      const domain = `www.${zone}`;
      await run(member, "app.add_domain", {
        appId: app.id,
        domain,
        dns: "dokkr",
      });
      await answer(source.agentToken);

      const planned = await plan(member, "app.move", {
        appId: app.id,
        serverId: target.server.id,
      });
      const effects = planned.effects.join("\n");
      expect(effects).toMatch(/keeps running on .* until .* serves it/);
      expect(effects).toContain(
        `Soroi Deploy points ${domain} at "${target.server.name}"`,
      );
      expect(effects).not.toMatch(/Stop the app/);

      await run(member, "app.move", {
        appId: app.id,
        serverId: target.server.id,
      });
      // No stop on the old server: the deploy on the new one comes first.
      expect(await claim(source.agentToken)).toEqual([]);
      expect(types(await answer(target.agentToken))).toEqual(["deployApp"]);
      await answer(target.agentToken);
      await answer(source.agentToken);

      const zones = await cloud.listResources(db, member.workspace.id, "zone");
      const zoneRow = zones.find((row) => row.name === zone);
      const { readZoneRecordSets } =
        await import("~/features/dns/server/service");
      const sets = (await readZoneRecordSets(db, zoneRow?.id ?? "")) ?? [];
      expect(
        sets.find((set) => set.name === "www" && set.type === "A")?.records,
      ).toEqual([{ value: target.server.data.ipv4 }]);

      expect(types(await answer(source.agentToken, "removeApp"))).toEqual([
        "removeApp",
      ]);
      expect(await moveOf(app.id)).toMatchObject({
        status: "failed",
        phase: "cleanup",
      });
      await expect(
        plan(member, "app.deploy", { appId: app.id }),
      ).rejects.toThrow(/did not finish. Retry it/);
      await expect(
        plan(member, "app.move", { appId: app.id, serverId: source.server.id }),
      ).rejects.toThrow(/Retry that move first/);

      const retry = await plan(member, "app.move", {
        appId: app.id,
        serverId: target.server.id,
      });
      expect(retry.summary).toBe('Retry the move of app "site"');
      await run(member, "app.move", {
        appId: app.id,
        serverId: target.server.id,
      });
      expect(types(await answer(source.agentToken))).toEqual(["removeApp"]);
      expect(await moveOf(app.id)).toMatchObject({ status: "done" });
    });

    it("refuses to move an app whose database another app uses, and the app that uses it", async () => {
      const { source, target, app, member } = await liveApp("ledger");
      const reader = await imageApp(member, source.server.id, "reader");
      await run(member, "app.share_database", {
        appId: reader.id,
        fromAppId: app.id,
        envKey: "POSTGRES_URL",
      });
      await answer(source.agentToken);
      await expect(
        plan(member, "app.move", { appId: app.id, serverId: target.server.id }),
      ).rejects.toThrow(/Other apps use the database of app "ledger"/);
      await expect(
        plan(member, "app.move", {
          appId: reader.id,
          serverId: target.server.id,
        }),
      ).rejects.toThrow(/uses another app's database \(role "reader_ledger"\)/);
    });

    it("refuses a move to the same server, during a deploy, and holds a push that arrives while the data moves", async () => {
      const { db } = t.get();
      const { source, target, app, member } = await liveApp("shed");
      await expect(
        plan(member, "app.move", { appId: app.id, serverId: source.server.id }),
      ).rejects.toThrow(/already runs on server/);
      // An agent that cannot run the copy commands yet.
      await poll(target.agentToken, 4);
      await expect(
        plan(member, "app.move", { appId: app.id, serverId: target.server.id }),
      ).rejects.toThrow(/agent on server ".*" is too old to move apps/);
      await poll(target.agentToken, HOST_PROTOCOL_VERSION);

      await run(member, "app.deploy", { appId: app.id });
      await expect(
        plan(member, "app.move", { appId: app.id, serverId: target.server.id }),
      ).rejects.toThrow(/is still running. Move the app when it is done/);
      await answer(source.agentToken);

      await run(member, "app.move", {
        appId: app.id,
        serverId: target.server.id,
      });
      const { queueDeployment } =
        await import("~/features/apps/server/deployments");
      const held = await queueDeployment(
        db,
        {
          appId: app.id,
          trigger: "ci",
          sourceKind: "image",
          sourceImage: "ghcr.io/acme/shed:2",
        },
        { box, now: new Date() },
      );
      expect(held.deployment?.status).toBe("queued");
      expect(types(withoutPrunes(await claim(source.agentToken)))).toEqual([]);
    });
  },
);
