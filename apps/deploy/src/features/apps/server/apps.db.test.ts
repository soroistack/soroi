import { generateKeyPairSync, randomUUID } from "node:crypto";
import type { HostSecurity } from "~/features/apps/host-protocol";
import type { GitProviders } from "~/features/apps/server/git-providers";
import type { OperationsDeps } from "~/features/operations/server/service";
import { blake2b } from "@noble/hashes/blake2.js";
import nacl from "tweetnacl";
import { beforeAll, describe, expect, it } from "vitest";
import { HOST_PROTOCOL_VERSION } from "~/features/apps/host-protocol";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import {
  createEncryption,
  generateToken,
  hashToken,
} from "~/platform/encryption";
import { createGithubClient } from "~/providers/github/client";
import { signGithubPayload } from "~/providers/github/webhook-signature";
import { createGitlabClient } from "~/providers/gitlab/client";

function urlOf(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

function bodyOf(init?: RequestInit) {
  return typeof init?.body === "string" ? init.body : null;
}

const databaseUrl = process.env.TEST_DATABASE_URL;

const box = createEncryption([`v1:${Buffer.alloc(32, 9).toString("base64")}`]);
const WEBHOOK_SECRET = "gh-webhook-secret";
const INSTALLATION = String(4_000_000 + Math.floor(Math.random() * 1_000_000));
const REPO_ID = 9001;
const HEAD = "1".repeat(40);
const SECOND = "2".repeat(40);
const THIRD = "3".repeat(40);

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

// The repository key pair the fake GitHub seals Actions secrets to.
const repoKeys = nacl.box.keyPair();

function openSealed(encryptedValue: string) {
  const sealed = Buffer.from(encryptedValue, "base64");
  const ephemeral = sealed.subarray(0, nacl.box.publicKeyLength);
  const opened = nacl.box.open(
    sealed.subarray(nacl.box.publicKeyLength),
    blake2b(Buffer.concat([ephemeral, repoKeys.publicKey]), {
      dkLen: nacl.box.nonceLength,
    }),
    ephemeral,
    repoKeys.secretKey,
  );
  if (!opened) throw new Error("The secret does not open.");
  return Buffer.from(opened).toString();
}

// A small fake of the GitHub REST API. It records every token it mints, status and secret.
function fakeGithub() {
  const minted: string[] = [];
  const statuses: { sha: string; state: string }[] = [];
  const secrets: { name: string; encryptedValue: string }[] = [];
  const fetch: typeof globalThis.fetch = (input, init) => {
    const url = urlOf(input);
    const path = new URL(url).pathname;
    const method = init?.method ?? "GET";
    if (
      method === "POST" &&
      path === `/app/installations/${INSTALLATION}/access_tokens`
    ) {
      const token = `ghs_${randomUUID().replaceAll("-", "")}`;
      minted.push(token);
      return Promise.resolve(
        Response.json({
          token,
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      );
    }
    if (path === `/app/installations/${INSTALLATION}`) {
      return Promise.resolve(
        Response.json({
          id: Number(INSTALLATION),
          account: { login: "acme", type: "Organization" },
          created_at: new Date().toISOString(),
        }),
      );
    }
    if (path === "/repos/acme/web") {
      return Promise.resolve(
        Response.json({
          id: REPO_ID,
          full_name: "acme/web",
          default_branch: "main",
          private: true,
          clone_url: "https://github.com/acme/web.git",
        }),
      );
    }
    const commit = /^\/repos\/acme\/web\/commits\/(.+)$/.exec(path);
    if (commit?.[1]) {
      const ref = decodeURIComponent(commit[1]);
      return Promise.resolve(
        Response.json({
          sha: /^[0-9a-f]{40}$/.test(ref) ? ref : HEAD,
          commit: { message: `Commit ${ref}`, author: { name: "Ada" } },
        }),
      );
    }
    if (path === "/repos/acme/web/actions/secrets/public-key") {
      return Promise.resolve(
        Response.json({
          key_id: "k1",
          key: Buffer.from(repoKeys.publicKey).toString("base64"),
        }),
      );
    }
    const secret = /^\/repos\/acme\/web\/actions\/secrets\/(\w+)$/.exec(path);
    if (method === "PUT" && secret?.[1]) {
      const body = JSON.parse(bodyOf(init) ?? "") as {
        encrypted_value: string;
      };
      secrets.push({ name: secret[1], encryptedValue: body.encrypted_value });
      return Promise.resolve(new Response(null, { status: 201 }));
    }
    const status = /^\/repos\/acme\/web\/statuses\/([0-9a-f]{40})$/.exec(path);
    if (method === "POST" && status?.[1]) {
      const body = JSON.parse(bodyOf(init) ?? "") as { state: string };
      statuses.push({ sha: status[1], state: body.state });
      return Promise.resolve(Response.json({}, { status: 201 }));
    }
    return Promise.resolve(
      Response.json({ message: "Not Found" }, { status: 404 }),
    );
  };
  return { minted, statuses, secrets, fetch };
}

describe.skipIf(!databaseUrl)("apps and deploys (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  const github = fakeGithub();
  const git: GitProviders = {
    github: createGithubClient({
      config: {
        appId: "1",
        privateKey,
        slug: "dokkr-test",
        clientId: "",
        clientSecret: "",
      },
      fetch: github.fetch,
    }),
    githubWebhookSecret: WEBHOOK_SECRET,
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
    const { createAgentApi } =
      await import("~/features/databases/server/agent-api");
    const schema = await import("~/features/apps/server/schema");
    const { AgentCommand } = await import("~/features/databases/server/schema");
    const appServers = await import("~/features/apps/server/app-servers");
    const service = await import("~/features/apps/server/service");
    const webhooks = await import("~/features/apps/server/webhooks");
    const ciDeploy = await import("~/features/apps/server/ci-deploy");
    const stash = await import("~/features/apps/server/env-stash");
    const deployments = await import("~/features/apps/server/deployments");
    const loaded = {
      git,
      box,
      baseUrl: "https://dokkr.test",
      now: () => new Date(),
    };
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
    };
    const deps: OperationsDeps = {
      registry: createRegistry([
        ...Object.values(createServerOperations(serverDeps)),
        ...Object.values(createDnsOperations(serverDeps)),
        ...Object.values(createAppOperations(appDeps)),
        createProjectOperations(serverDeps).setup,
      ]),
      guards: edgeDeps.guards,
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
      serverDeps,
      loaded,
      agentApi,
      schema,
      AgentCommand,
      appServers,
      service,
      webhooks,
      ciDeploy,
      stash,
      deployments,
    };
  }

  function mods() {
    if (!m) throw new Error("Not loaded.");
    return m;
  }

  beforeAll(async () => {
    m = await load();
  });

  type Member = Awaited<ReturnType<typeof t.createMember>>;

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
      return planned.execution.result as Record<string, unknown>;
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
    return executed.result as Record<string, unknown>;
  }

  // A member with an app server whose agent has bootstrapped, and a GitHub connection.
  async function appServerMember(installation = INSTALLATION) {
    const { db, drizzle } = t.get();
    const member = await t.createMember();
    const server = await t.createServer(
      member,
      `app-${member.user.id.slice(0, 6)}`,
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
    expect(booted.status).toBe(200);
    const agentToken = (booted.body as { agentToken: string }).agentToken;
    const { GitConnection } = mods().schema;
    await db
      .delete(GitConnection)
      .where(
        drizzle.and(
          drizzle.eq(GitConnection.provider, "github"),
          drizzle.eq(GitConnection.externalId, installation),
        ),
      );
    const [connection] = await db
      .insert(GitConnection)
      .values({
        workspaceId: member.workspace.id,
        provider: "github",
        externalId: installation,
        accountLogin: "acme",
      })
      .returning();
    if (!connection) throw new Error("No connection.");
    return { member, server, profile, agentToken, connection };
  }

  function poll(
    agentToken: string,
    running: string[] = [],
    options: { security?: HostSecurity } = {},
  ) {
    return mods().agentApi.poll(t.get().db, {
      authorization: `Bearer ${agentToken}`,
      body: {
        agentVersion: "test",
        binarySha256: null,
        metrics: null,
        hostMetrics: {
          cpuPercent: 40,
          memoryUsedBytes: 1e9,
          memoryTotalBytes: 4e9,
          diskUsedBytes: 1e9,
          diskTotalBytes: 4e10,
          apps: [
            {
              appSlug: "web",
              state: "running",
              image: null,
              cpuPercent: 12,
              memoryBytes: 2e8,
              memoryLimitBytes: 5.12e8,
              restarts: 0,
            },
          ],
          ...(options.security ? { security: options.security } : {}),
        },
        hostProtocol: HOST_PROTOCOL_VERSION,
        running,
        setup: { state: "done", step: "done" },
      },
    });
  }

  interface Envelope {
    id: string;
    command: Record<string, unknown>;
  }

  async function claim(agentToken: string) {
    const response = await poll(agentToken);
    expect(response.status).toBe(200);
    return (response.body as { commands: Envelope[] }).commands;
  }

  function report(
    agentToken: string,
    commandId: string,
    ok: boolean,
    image?: string,
  ) {
    return mods().agentApi.result(t.get().db, {
      authorization: `Bearer ${agentToken}`,
      body: {
        commandId,
        ok,
        error: ok ? null : "npm ERR! build failed",
        output: image
          ? { kind: "deploy", image, durationMs: 1000 }
          : { kind: "none" },
      },
    });
  }

  async function deploymentsOf(appId: string) {
    const { db, drizzle } = t.get();
    const { Deployment } = mods().schema;
    return db
      .select()
      .from(Deployment)
      .where(drizzle.eq(Deployment.appId, appId))
      .orderBy(Deployment.number);
  }

  function createWebApp(
    member: Member,
    serverId: string,
    connectionId: string,
    name = "web",
  ) {
    return run(member, "app.create", {
      serverId,
      name,
      source: { kind: "git", connectionId, repo: "acme/web", branch: "main" },
    });
  }

  function pushBody(
    sha: string,
    ref = "refs/heads/main",
    installation = INSTALLATION,
    pushedAt = new Date(),
  ) {
    return JSON.stringify({
      ref,
      after: sha,
      deleted: false,
      repository: {
        id: REPO_ID,
        full_name: "acme/web",
        pushed_at: Math.floor(pushedAt.getTime() / 1000),
      },
      installation: { id: Number(installation) },
      head_commit: {
        id: sha,
        message: `Push ${sha.slice(0, 3)}`,
        author: { name: "Ada" },
      },
    });
  }

  function push(
    rawBody: string,
    deliveryId: string = randomUUID(),
    secret = WEBHOOK_SECRET,
  ) {
    return mods().webhooks.handleGithubWebhook(
      t.get().db,
      {
        rawBody,
        signature: signGithubPayload(rawBody, secret),
        event: "push",
        deliveryId,
      },
      mods().loaded,
    );
  }

  it("refuses apps on a server without the app server profile", async () => {
    const member = await t.createMember();
    const server = await t.createServer(member, "plain");
    await expect(
      run(member, "app.create", {
        serverId: server.id,
        name: "web",
        source: { kind: "image" },
      }),
    ).rejects.toThrow(/is not an app server/);
  });

  it("creates a git app, mints a clone token only on claim, and never stores it", async () => {
    const { db, drizzle } = t.get();
    const { member, server, profile, agentToken, connection } =
      await appServerMember();
    const mintedBefore = github.minted.length;
    const created = await createWebApp(member, server.id, connection.id);
    const deployment = created.deployment as {
      deploymentId: string;
      status: string;
    };
    expect(deployment.status).toBe("building");
    // Reading the head commit mints a token too, but none goes into the command queue.
    const { AgentCommand } = mods();
    const queued = await db
      .select()
      .from(AgentCommand)
      .where(drizzle.eq(AgentCommand.appServerId, profile.id));
    expect(queued.map((row) => row.type)).toEqual(["deployApp"]);
    const queuedText = JSON.stringify(queued);
    for (const token of github.minted) expect(queuedText).not.toContain(token);
    expect(github.statuses).toContainEqual({ sha: HEAD, state: "pending" });

    const mintedBeforeClaim = github.minted.length;
    expect(mintedBeforeClaim).toBeGreaterThan(mintedBefore);
    const commands = await claim(agentToken);
    expect(commands).toHaveLength(1);
    const command = commands[0]?.command as {
      type: string;
      source: {
        kind: string;
        cloneToken: string;
        commitSha: string;
        repoUrl: string;
      };
      env: Record<string, string>;
      app: { sharedDatabase?: boolean };
    };
    expect(command.type).toBe("deployApp");
    // Without a database the agent keeps Postgres off the app's network.
    expect(command.app.sharedDatabase).toBe(false);
    expect(command.source).toMatchObject({
      kind: "git",
      commitSha: HEAD,
      repoUrl: "https://github.com/acme/web.git",
    });
    expect(github.minted.length).toBe(mintedBeforeClaim + 1);
    const cloneToken = command.source.cloneToken;
    expect(cloneToken).toBe(github.minted.at(-1));
    expect(command.env.PORT).toBe("3000");

    // The token is in no table: not the queue, the deployment, the plan or the audit log.
    const after = await db
      .select()
      .from(AgentCommand)
      .where(drizzle.eq(AgentCommand.appServerId, profile.id));
    const rows = await deploymentsOf(String(created.id));
    const stored = JSON.stringify({
      after,
      rows,
      plans: await t.storedText(member.workspace.id),
    });
    expect(stored).not.toContain(cloneToken);
  });

  it("ingests logs once per seq, marks the release, and caps the size", async () => {
    const { db } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const deploymentId = (created.deployment as { deploymentId: string })
      .deploymentId;
    const send = (seq: number, stream: string, lines: string[]) =>
      mods().agentApi.deploymentLog(db, {
        authorization: `Bearer ${agentToken}`,
        body: { deploymentId, stream, seq, lines },
      });
    expect((await send(0, "build", ["step 1", "step 2"])).body).toEqual({
      ok: true,
      stored: true,
    });
    expect((await send(0, "build", ["step 1", "step 2"])).body).toEqual({
      ok: true,
      stored: false,
    });
    expect((await send(1, "deploy", ["starting"])).status).toBe(200);
    const [row] = await deploymentsOf(String(created.id));
    expect(row?.status).toBe("releasing");

    const big = Array.from({ length: 500 }, () => "x".repeat(2500));
    expect((await send(2, "deploy", big)).body).toEqual({
      ok: true,
      stored: true,
    });
    expect((await send(3, "deploy", big)).body).toEqual({
      ok: true,
      stored: false,
    });
    expect((await send(4, "deploy", ["late"])).body).toEqual({
      ok: true,
      stored: false,
    });
    const logs = await mods().service.readDeploymentLogs(db, deploymentId, {
      limit: 50,
    });
    expect(logs.map((chunk) => chunk.lines.length)).toEqual([2, 1, 500, 1]);
    expect(logs.at(-1)?.lines[0]).toMatch(/longer than Soroi Deploy keeps/);
    const [capped] = await deploymentsOf(String(created.id));
    expect(capped?.logTruncated).toBe(true);

    // Another server's agent cannot write into this deployment.
    const other = await appServerMember(String(Number(INSTALLATION) + 1));
    const foreign = await mods().agentApi.deploymentLog(db, {
      authorization: `Bearer ${other.agentToken}`,
      body: { deploymentId, stream: "build", seq: 9, lines: ["x"] },
    });
    expect(foreign.status).toBe(404);
  });

  it("verifies webhook signatures, queues pushes to the app's branch only, and ignores replays", async () => {
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");
    await report(
      agentToken,
      first.id,
      true,
      `dokkr/web:${(created.deployment as { deploymentId: string }).deploymentId}`,
    );

    const body = pushBody(SECOND);
    expect((await push(body, "d-1", "wrong-secret")).status).toBe(401);
    expect((await push(pushBody(SECOND, "refs/heads/dev"))).body).toEqual({
      ignored: "no app on this branch",
    });
    expect((await push(pushBody(SECOND, "refs/tags/v1"))).body).toEqual({
      ignored: "not a branch push",
    });
    const accepted = await push(body, "d-1");
    expect(accepted).toMatchObject({ status: 202, body: { queued: 1 } });
    await accepted.after();
    expect(github.statuses).toContainEqual({ sha: SECOND, state: "pending" });
    // GitHub redelivers with the same ID; a second delivery of the same commit is also a no-op.
    expect((await push(body, "d-1")).body).toEqual({ queued: 0 });
    expect((await push(body, "d-2")).body).toEqual({ queued: 0 });
    const rows = await deploymentsOf(appId);
    expect(rows.map((row) => [row.trigger, row.commitSha, row.status])).toEqual(
      [
        ["manual", HEAD, "live"],
        ["push", SECOND, "building"],
      ],
    );
  });

  it("queues nothing for a recorded push replayed with a new delivery ID after a newer push went live", async () => {
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");
    await report(agentToken, first.id, true, "dokkr/web:first");

    const recorded = pushBody(SECOND);
    expect((await push(recorded, "d-second")).body).toEqual({ queued: 1 });
    const deploysOnly = async () =>
      (await claim(agentToken)).filter(
        (entry) => entry.command.type === "deployApp",
      );
    const [second] = await deploysOnly();
    if (!second) throw new Error("No command.");
    await report(agentToken, second.id, true, "dokkr/web:second");
    expect((await push(pushBody(THIRD))).body).toEqual({ queued: 1 });
    const [third] = await deploysOnly();
    if (!third) throw new Error("No command.");
    await report(agentToken, third.id, true, "dokkr/web:third");

    // X-GitHub-Delivery is not signed, so a replay can carry any delivery ID.
    expect((await push(recorded, "forged-delivery")).body).toEqual({
      queued: 0,
    });
    const rows = await deploymentsOf(appId);
    expect(rows.map((row) => [row.commitSha, row.status])).toEqual([
      [HEAD, "superseded"],
      [SECOND, "superseded"],
      [THIRD, "live"],
    ]);

    // A later push of an older commit, e.g. a force push back to it, still deploys.
    const later = new Date(Date.now() + 5 * 60_000);
    expect(
      (await push(pushBody(SECOND, "refs/heads/main", INSTALLATION, later)))
        .body,
    ).toEqual({ queued: 1 });
  });

  it("refuses a signed push older than the replay window", async () => {
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");
    await report(agentToken, first.id, true, "dokkr/web:first");

    const { GITHUB_PUSH_MAX_AGE_MS } = mods().webhooks;
    const old = new Date(Date.now() - GITHUB_PUSH_MAX_AGE_MS - 60_000);
    const stale = await push(
      pushBody(SECOND, "refs/heads/main", INSTALLATION, old),
    );
    expect(stale.status).toBe(202);
    expect(stale.body).toEqual({
      ignored: "push is older than 15 minutes; deploy it with deploy_app",
    });
    const recent = new Date(Date.now() - GITHUB_PUSH_MAX_AGE_MS + 60_000);
    expect(
      (await push(pushBody(SECOND, "refs/heads/main", INSTALLATION, recent)))
        .body,
    ).toEqual({ queued: 1 });
    expect((await deploymentsOf(appId)).map((row) => row.commitSha)).toEqual([
      HEAD,
      SECOND,
    ]);
  });

  it("builds one deployment at a time, cancels older queued ones, supersedes on live, and rolls back to the right image", async () => {
    const { db, drizzle } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const firstId = (created.deployment as { deploymentId: string })
      .deploymentId;
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");

    await push(pushBody(SECOND));
    await push(pushBody(THIRD));
    let rows = await deploymentsOf(appId);
    expect(rows.map((row) => row.status)).toEqual([
      "building",
      "cancelled",
      "queued",
    ]);
    expect(await claim(agentToken)).toEqual([]);

    await report(agentToken, first.id, true, `dokkr/web:${firstId}`);
    rows = await deploymentsOf(appId);
    expect(rows.map((row) => row.status)).toEqual([
      "live",
      "cancelled",
      "building",
    ]);
    const [third] = await claim(agentToken);
    if (!third) throw new Error("No command.");
    expect((third.command.source as { commitSha: string }).commitSha).toBe(
      THIRD,
    );
    const thirdId = rows[2]?.id ?? "";
    await report(agentToken, third.id, true, `dokkr/web:${thirdId}`);
    rows = await deploymentsOf(appId);
    expect(rows.map((row) => row.status)).toEqual([
      "superseded",
      "cancelled",
      "live",
    ]);
    expect(github.statuses).toContainEqual({ sha: THIRD, state: "success" });

    // A failed deploy leaves the live version and the app's status alone.
    await run(member, "app.deploy", { appId, commitSha: SECOND });
    const [failing] = await claim(agentToken);
    if (!failing) throw new Error("No command.");
    await report(agentToken, failing.id, false);
    const { App } = mods().schema;
    const [app] = await db.select().from(App).where(drizzle.eq(App.id, appId));
    expect(app).toMatchObject({ status: "live", currentDeploymentId: thirdId });
    expect((await deploymentsOf(appId)).at(-1)).toMatchObject({
      status: "failed",
      error: "npm ERR! build failed",
    });

    await expect(
      run(member, "app.rollback", { appId, deploymentId: rows[1]?.id ?? "" }),
    ).rejects.toThrow(/never went live/);
    await expect(
      run(member, "app.rollback", { appId, deploymentId: thirdId }),
    ).rejects.toThrow(/already live/);
    const rolled = await run(member, "app.rollback", {
      appId,
      deploymentId: firstId,
    });
    expect(rolled).toMatchObject({ rollbackOf: firstId, status: "building" });
    const [rollback] = await claim(agentToken);
    expect(rollback?.command).toMatchObject({
      type: "rollbackApp",
      image: `dokkr/web:${firstId}`,
    });

    const { listDeployments } = await import("~/features/apps/server/service");
    const { listRecentDeployments } =
      await import("~/features/apps/server/stack-overview");
    const page = await listDeployments(db, member.workspace.id, {
      appId,
      limit: 10,
    });
    expect(page.items[0]).toMatchObject({
      trigger: "rollback",
      rollbackOfNumber: 1,
    });
    expect(page.items.at(-1)).toMatchObject({ rollbackOfNumber: null });
    const [newest] = await listRecentDeployments(db, member.workspace.id);
    expect(newest).toMatchObject({ trigger: "rollback", rollbackOfNumber: 1 });
  });

  it("restarts a live app on its own network only when no deploy is on its way", async () => {
    const { db } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const firstId = (created.deployment as { deploymentId: string })
      .deploymentId;
    const { queueEnvRestart } =
      await import("~/features/apps/server/deployments");
    const restart = () =>
      queueEnvRestart(
        db,
        { appId, userId: null, onlyWhenIdle: true },
        { box, now: new Date() },
      );

    // The first deploy still builds, so nothing is live and nothing restarts.
    expect(await restart()).toBeNull();
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");
    await push(pushBody(SECOND));
    await report(agentToken, first.id, true, `dokkr/web:${firstId}`);
    // The pushed commit is on its way and moves the app itself.
    expect((await restart())?.deployment).toBeNull();
    const [second] = await claim(agentToken);
    if (!second) throw new Error("No command.");
    await report(agentToken, second.id, false);

    const queued = await restart();
    expect(queued?.deployment).toMatchObject({ trigger: "restart" });
    const [command] = await claim(agentToken);
    expect(command?.command).toMatchObject({
      type: "rollbackApp",
      image: `dokkr/web:${firstId}`,
      app: { sharedDatabase: false },
    });
  });

  it("asks a person when an agent changes what an app runs", async () => {
    const { db, operations } = t.get();
    const { member, server, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const statusOf = async (
      operation: string,
      input: Record<string, unknown>,
    ) => {
      const planned = await operations.planOperation(
        db,
        {
          workspace: member.workspace,
          actor: {
            type: "mcp",
            userId: member.user.id,
            tokenId: randomUUID(),
            scope: "write",
            spendCapCents: 0,
          },
          operation,
          input: { appId, ...input },
        },
        mods().deps,
      );
      if (!planned.ok) throw new Error(planned.message);
      return planned.plan.status;
    };
    const update = (input: Record<string, unknown>) =>
      statusOf("app.update_settings", input);
    expect(await update({ memoryMb: 1024 })).toBe("approved");
    expect(await update({ releaseCommand: "env" })).toBe("pending");
    expect(await update({ branch: "other" })).toBe("pending");
    expect(await update({ build: { rootDirectory: "x" } })).toBe("pending");
    expect(await statusOf("app.deploy", { commitSha: SECOND })).toBe("pending");
    expect(await statusOf("app.deploy", {})).toBe("approved");
  });

  it("keeps the first image of an image app created without a deploy, so deploy_app runs it", async () => {
    const { db, drizzle } = t.get();
    const { member, server } = await appServerMember();
    const { App } = mods().schema;
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "held",
      source: { kind: "image", image: "ghcr.io/acme/held:1" },
      deployNow: false,
      deployOnPush: false,
    });
    expect(created.deployment).toBeNull();
    const [row] = await db
      .select({ pendingImage: App.pendingImage })
      .from(App)
      .where(drizzle.eq(App.id, String(created.id)));
    expect(row?.pendingImage).toMatchObject({ image: "ghcr.io/acme/held:1" });
  });

  it("sends registry credentials only to their own registry", async () => {
    const { db, drizzle } = t.get();
    const { member, server, agentToken } = await appServerMember();
    const { App } = mods().schema;
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "img",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const token = generateToken("odp");
    await db
      .update(App)
      .set({
        deployTokenHash: hashToken(token),
        registryHost: "ghcr.io",
        registryUser: "acme",
        encryptedRegistryPassword: box.encrypt("secret"),
      })
      .where(drizzle.eq(App.id, appId));
    const sourceOf = async (image: string) => {
      await mods().ciDeploy.handleCiDeploy(
        db,
        {
          authorization: `Bearer ${token}`,
          body: { image },
          limit: () => true,
        },
        { box, now: new Date(), baseUrl: "https://dokkr.test" },
      );
      const envelope = (await claim(agentToken)).find(
        (entry) => entry.command.type === "deployApp",
      );
      if (!envelope) throw new Error("No deploy command.");
      await report(agentToken, envelope.id, false);
      return (envelope.command as { source: Record<string, unknown> }).source;
    };
    expect(await sourceOf("evil.test/x:1")).not.toHaveProperty(
      "registryPassword",
    );
    expect(await sourceOf("ghcr.io.evil.test/x:1")).not.toHaveProperty(
      "registryPassword",
    );
    expect(await sourceOf("ghcr.io/acme/x:1")).toMatchObject({
      registryPassword: "secret",
    });
  });

  it("checks the GitLab hook token per app and deploys only its branch", async () => {
    const { db, drizzle } = t.get();
    const { member, server } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "lab",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const token = generateToken("ogl");
    const { App } = mods().schema;
    await db
      .update(App)
      .set({
        sourceMode: "git",
        gitProvider: "gitlab",
        repoId: "77",
        repoFullName: "acme/lab",
        repoCloneUrl: "https://gitlab.test/acme/lab.git",
        branch: "main",
        webhookTokenHash: hashToken(token),
      })
      .where(drizzle.eq(App.id, appId));
    const hook = (
      headerToken: string | null,
      ref = "refs/heads/main",
      projectId = 77,
    ) =>
      mods().webhooks.handleGitlabWebhook(
        db,
        {
          rawBody: JSON.stringify({
            object_kind: "push",
            ref,
            after: SECOND,
            checkout_sha: SECOND,
            project: { id: projectId },
            commits: [{ id: SECOND, message: "Fix", author: { name: "Lin" } }],
          }),
          token: headerToken,
          event: "Push Hook",
          deliveryId: "gl-1",
        },
        mods().loaded,
      );
    expect((await hook(null)).status).toBe(401);
    expect((await hook(`${token}x`)).status).toBe(401);
    expect((await hook(token, "refs/heads/dev")).body).toEqual({
      ignored: "not this app's branch",
    });
    expect((await hook(token, "refs/heads/main", 78)).body).toEqual({
      ignored: "not this app's branch",
    });
    expect((await hook(token)).body).toEqual({ queued: 1 });
    expect((await hook(token)).body).toEqual({ queued: 0 });
    const rows = await deploymentsOf(appId);
    expect(
      rows.map((row) => [row.trigger, row.commitSha, row.commitAuthor]),
    ).toEqual([["push", SECOND, "Lin"]]);
  });

  it("runs new apps in auto mode and refuses a reservation the server cannot keep free", async () => {
    const { db, drizzle, operations } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const [first] = await claim(agentToken);
    expect(first?.command).toMatchObject({
      type: "deployApp",
      app: { resourceMode: "auto" },
    });
    if (!first) throw new Error("No command.");
    await report(
      agentToken,
      first.id,
      true,
      `dokkr/web:${(created.deployment as { deploymentId: string }).deploymentId}`,
    );

    const planned = await operations.planOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "app.update_settings",
        input: { appId, resourceMode: "reserved", memoryMb: 1024, cpus: 2 },
      },
      mods().deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.plan.effects).toEqual([
      "Change the resource mode from auto to reserved",
      "Change the reserved memory (MB) from 512 to 1024",
      "Change the reserved CPU from 1 to 2",
      "Takes effect with the next deploy",
    ]);
    await expect(
      run(member, "app.update_settings", {
        appId,
        resourceMode: "reserved",
        memoryMb: 65_536,
      }),
    ).rejects.toThrow(/Reserved apps would hold 64 GB/);

    // A server that is already over its memory may still shrink a reservation.
    const { App } = mods().schema;
    await db
      .update(App)
      .set({ resourceMode: "reserved", memoryMb: 65_536 })
      .where(drizzle.eq(App.id, appId));
    await run(member, "app.update_settings", { appId, memoryMb: 60_000 });
    await run(member, "app.update_settings", { appId, resourceMode: "auto" });
    const [stored] = await db
      .select({ resourceMode: App.resourceMode, memoryMb: App.memoryMb })
      .from(App)
      .where(drizzle.eq(App.id, appId));
    expect(stored).toEqual({ resourceMode: "auto", memoryMb: 60_000 });
  });

  it("deploys by hand only while deploy on push is off", async () => {
    const { db, drizzle, operations } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");
    await report(
      agentToken,
      first.id,
      true,
      `dokkr/web:${(created.deployment as { deploymentId: string }).deploymentId}`,
    );

    const planned = await operations.planOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "app.update_settings",
        input: { appId, deployOnPush: false },
      },
      mods().deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.plan.effects).toEqual([
      "Stop deploying on every push to main; deploy by hand only",
    ]);
    await run(member, "app.update_settings", { appId, deployOnPush: false });
    const { App } = mods().schema;
    const [stored] = await db
      .select()
      .from(App)
      .where(drizzle.eq(App.id, appId));
    expect(stored?.deployOnPush).toBe(false);
    await expect(
      run(member, "app.update_settings", { appId, deployOnPush: false }),
    ).rejects.toThrow(/Nothing changes/);

    expect((await push(pushBody(SECOND))).body).toEqual({
      ignored: "deploy on push is off",
    });
    const manual = await run(member, "app.deploy", {
      appId,
      commitSha: SECOND,
    });
    expect(manual).toMatchObject({ status: "building" });

    await run(member, "app.update_settings", { appId, deployOnPush: true });
    expect((await push(pushBody(THIRD))).body).toEqual({ queued: 1 });
    const rows = await deploymentsOf(appId);
    expect(rows.map((row) => [row.trigger, row.commitSha])).toEqual([
      ["manual", HEAD],
      ["manual", SECOND],
      ["push", THIRD],
    ]);
  });

  it("skips GitLab pushes while deploy on push is off", async () => {
    const { db, drizzle } = t.get();
    const { member, server } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "lab",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const token = generateToken("ogl");
    const { App } = mods().schema;
    await db
      .update(App)
      .set({
        sourceMode: "git",
        gitProvider: "gitlab",
        repoId: "77",
        repoFullName: "acme/lab",
        repoCloneUrl: "https://gitlab.test/acme/lab.git",
        branch: "main",
        deployOnPush: false,
        webhookTokenHash: hashToken(token),
      })
      .where(drizzle.eq(App.id, appId));
    const hooked = await mods().webhooks.handleGitlabWebhook(
      db,
      {
        rawBody: JSON.stringify({
          object_kind: "push",
          ref: "refs/heads/main",
          after: SECOND,
          checkout_sha: SECOND,
          project: { id: 77 },
          commits: [],
        }),
        token,
        event: "Push Hook",
        deliveryId: "gl-off",
      },
      mods().loaded,
    );
    expect(hooked.body).toEqual({ ignored: "deploy on push is off" });
    expect(await deploymentsOf(appId)).toEqual([]);
  });

  function planOf(
    member: Member,
    operation: string,
    input: Record<string, unknown>,
    actor: Member["actor"] | "mcp" = member.actor,
  ) {
    return t.get().operations.planOperation(
      t.get().db,
      {
        workspace: member.workspace,
        actor:
          actor === "mcp"
            ? {
                type: "mcp",
                userId: member.user.id,
                tokenId: randomUUID(),
                scope: "write",
                spendCapCents: 0,
              }
            : actor,
        operation,
        input,
      },
      mods().deps,
    );
  }

  async function effectsOf(
    member: Member,
    operation: string,
    input: Record<string, unknown>,
  ) {
    const planned = await planOf(member, operation, input);
    if (!planned.ok) throw new Error(planned.message);
    return planned.plan.effects;
  }

  function ciCall(token: string, body: Record<string, unknown>) {
    return mods().ciDeploy.handleCiDeploy(
      t.get().db,
      { authorization: `Bearer ${token}`, body, limit: () => true },
      { box, now: new Date(), baseUrl: "https://dokkr.test" },
    );
  }

  it("saves a new deploy token only in the repository's Actions secrets", async () => {
    const { member, server } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "ci-img",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const input = { appId, repo: "acme/web" };

    const fromAgent = await planOf(member, "app.connect_ci", input, "mcp");
    if (!fromAgent.ok) throw new Error(fromAgent.message);
    expect(fromAgent.plan.status).toBe("pending");
    expect(fromAgent.plan.effects).toEqual([
      'Make a new deploy token for app "ci-img"',
      "Save it as the Actions secret DOKKR_DEPLOY_TOKEN_CI_IMG in acme/web. Nobody sees the token",
    ]);

    const result = await run(member, "app.connect_ci", input);
    expect(result).toEqual({
      appId,
      repo: "acme/web",
      secretName: "DOKKR_DEPLOY_TOKEN_CI_IMG",
    });
    const saved = github.secrets.at(-1);
    expect(saved?.name).toBe("DOKKR_DEPLOY_TOKEN_CI_IMG");
    const token = openSealed(saved?.encryptedValue ?? "");
    expect(
      (await ciCall(token, { image: "ghcr.io/acme/ci-img:1" })).status,
    ).toBe(202);
  });

  it("switches a git app to CI images and back without touching what runs", async () => {
    const { db, drizzle } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const firstId = (created.deployment as { deploymentId: string })
      .deploymentId;
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");
    await report(agentToken, first.id, true, `dokkr/web:${firstId}`);
    // Image prunes after a deploy are not deploys.
    const deploysClaimed = async () =>
      (await claim(agentToken)).filter(
        (entry) => entry.command.type !== "pruneImages",
      );
    const { App, AppEnvVar } = mods().schema;
    await db.insert(AppEnvVar).values({
      appId,
      key: "MODE",
      encryptedValue: box.encrypt("prod"),
    });
    const appRow = async () => {
      const [row] = await db
        .select()
        .from(App)
        .where(drizzle.eq(App.id, appId));
      if (!row) throw new Error("No app.");
      return row;
    };

    // Changing what code runs needs a person when an agent asks.
    const fromAgent = await planOf(
      member,
      "app.change_source",
      { appId, source: { kind: "image" } },
      "mcp",
    );
    if (!fromAgent.ok) throw new Error(fromAgent.message);
    expect(fromAgent.plan.status).toBe("pending");
    expect(
      await effectsOf(member, "app.change_source", {
        appId,
        source: { kind: "image" },
      }),
    ).toEqual([
      "Stop building acme/web (branch main) on the server. Pushes no longer deploy.",
      "Run the images your CI builds and sends to Soroi Deploy's deploy hook",
      "Stop using the build settings, because CI builds the images: build mode auto (Dockerfile, else detect the language). Soroi Deploy keeps them for a switch back to git",
      "Deploy each image CI sends at once",
      "The app has no deploy token yet: create one on its Deploy method tab. Soroi Deploy shows it once.",
      "Keep the link to acme/web, so switching back is one step",
      "Nothing restarts: the running version keeps serving. Env vars, databases, domains and deploy history stay, and rollbacks still run earlier deployments.",
    ]);

    const switched = await run(member, "app.change_source", {
      appId,
      source: { kind: "image" },
    });
    expect(switched).toMatchObject({
      sourceMode: "image",
      deployTokenSet: false,
    });
    expect(await appRow()).toMatchObject({
      sourceMode: "image",
      gitConnectionId: connection.id,
      repoFullName: "acme/web",
      branch: "main",
      status: "live",
      currentDeploymentId: firstId,
    });
    expect(await deploysClaimed()).toEqual([]);
    const envRows = await db
      .select({ key: AppEnvVar.key })
      .from(AppEnvVar)
      .where(drizzle.eq(AppEnvVar.appId, appId));
    expect(envRows).toEqual([{ key: "MODE" }]);
    await expect(
      run(member, "app.change_source", { appId, source: { kind: "image" } }),
    ).rejects.toThrow(/already runs images from CI/);

    // Pushes, runtime patches and deploy_app no longer build from git.
    expect((await push(pushBody(SECOND))).body).toEqual({
      ignored: "no app on this branch",
    });
    expect(
      await mods().service.queuePatchDeployment(db, appId, {
        box,
        now: new Date(),
      }),
    ).toBeNull();
    await expect(run(member, "app.deploy", { appId })).rejects.toThrow(
      /has no image yet/,
    );
    const detail = await mods().service.getAppDetail(
      db,
      member.workspace.id,
      appId,
    );
    expect(detail.git).toBeNull();
    expect(detail.linkedRepo).toMatchObject({
      repo: "acme/web",
      branch: "main",
    });

    // CI deploys an image, and a rollback still runs the git build.
    const token = generateToken("odp");
    await db
      .update(App)
      .set({ deployTokenHash: hashToken(token) })
      .where(drizzle.eq(App.id, appId));
    expect(
      (await ciCall(token, { image: "ghcr.io/acme/web:2", commitSha: SECOND }))
        .status,
    ).toBe(202);
    const [ci] = await deploysClaimed();
    if (!ci) throw new Error("No command.");
    expect(ci.command).toMatchObject({
      type: "deployApp",
      source: { kind: "image", image: "ghcr.io/acme/web:2" },
    });
    const ciId = (await deploymentsOf(appId)).at(-1)?.id ?? "";
    await report(agentToken, ci.id, true, `dokkr/web:${ciId}`);
    await run(member, "app.rollback", { appId, deploymentId: firstId });
    const [rollback] = await deploysClaimed();
    expect(rollback?.command).toMatchObject({
      type: "rollbackApp",
      image: `dokkr/web:${firstId}`,
    });
    if (!rollback) throw new Error("No command.");
    await report(agentToken, rollback.id, true, `dokkr/web:${firstId}`);

    // Back to git in one step, with the kept repository.
    expect(
      await effectsOf(member, "app.change_source", {
        appId,
        source: { kind: "git" },
      }),
    ).toContain("Deploy every push to main");
    await run(member, "app.change_source", { appId, source: { kind: "git" } });
    expect(await appRow()).toMatchObject({
      sourceMode: "git",
      repoFullName: "acme/web",
      repoId: String(REPO_ID),
      branch: "main",
    });
    expect(await deploysClaimed()).toEqual([]);
    expect((await push(pushBody(THIRD))).body).toEqual({ queued: 1 });
  });

  it("drops a Railpack start command when an app switches to CI images, refuses git-only build settings, and restores the command on the way back", async () => {
    const { db, drizzle } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    const railpackStart = "cd apps/site && bun server.ts";
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "site",
      source: {
        kind: "git",
        connectionId: connection.id,
        repo: "acme/web",
        branch: "main",
      },
      build: { rootDirectory: "apps/site", startCommand: railpackStart },
    });
    const appId = String(created.id);
    const firstId = (created.deployment as { deploymentId: string })
      .deploymentId;
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");
    await mods().agentApi.result(db, {
      authorization: `Bearer ${agentToken}`,
      body: {
        commandId: first.id,
        ok: true,
        error: null,
        output: {
          kind: "deploy",
          image: `dokkr/site:${firstId}`,
          durationMs: 1000,
          buildKind: "railpack",
          runtimes: [],
        },
      },
    });
    const { App } = mods().schema;
    const buildOf = async () => {
      const [row] = await db
        .select({ build: App.build })
        .from(App)
        .where(drizzle.eq(App.id, appId));
      if (!row) throw new Error("No app.");
      return row.build;
    };

    const toImage = (startCommand?: "keep" | "clear") =>
      effectsOf(member, "app.change_source", {
        appId,
        source: { kind: "image", ...(startCommand ? { startCommand } : {}) },
      });
    const effects = await toImage();
    expect(effects).toContain(
      "Stop using the build settings, because CI builds the images: build mode auto (Dockerfile, else detect the language), root directory apps/site. Soroi Deploy keeps them for a switch back to git",
    );
    expect(effects).toContain(
      `Clear the start command \`${railpackStart}\`, which Railpack baked into its builds: each CI image runs its own CMD. A switch back to git restores it`,
    );
    expect(await toImage("keep")).toContain(
      `Keep the start command \`${railpackStart}\`: it replaces the CMD of every CI image. Railpack baked it into the live version, so it may not fit the CI image. Set startCommand to "clear" to run each image's own CMD`,
    );

    await run(member, "app.change_source", {
      appId,
      source: { kind: "image" },
    });
    expect(await buildOf()).toEqual({
      mode: "auto",
      dockerfilePath: "Dockerfile",
      rootDirectory: "apps/site",
      gitStartCommand: railpackStart,
    });

    // CI builds the image, so the git-only build settings are refused with a reason.
    await expect(
      run(member, "app.update_settings", {
        appId,
        build: { rootDirectory: "apps/web" },
      }),
    ).rejects.toThrow(
      /runs images from CI, so Soroi Deploy does not build it and its root directory would not apply/,
    );
    await expect(
      run(member, "app.update_settings", {
        appId,
        build: { mode: "dockerfile", buildCommand: "bun run build" },
      }),
    ).rejects.toThrow(/its build mode, build command would not apply/);
    // The start command still replaces the image's CMD. Other build settings stay as they were.
    expect(
      await effectsOf(member, "app.update_settings", {
        appId,
        build: { startCommand: "bun server.ts", rootDirectory: "apps/site" },
      }),
    ).toEqual([
      "Change the start command, which replaces the CMD of every image, from none to bun server.ts",
      "Takes effect with the next deploy",
    ]);
    await run(member, "app.update_settings", {
      appId,
      build: { startCommand: "bun server.ts" },
    });
    expect(await buildOf()).toEqual({
      mode: "auto",
      dockerfilePath: "Dockerfile",
      rootDirectory: "apps/site",
      startCommand: "bun server.ts",
      gitStartCommand: railpackStart,
    });
    const token = generateToken("odp");
    await db
      .update(App)
      .set({ deployTokenHash: hashToken(token) })
      .where(drizzle.eq(App.id, appId));
    expect(
      (await ciCall(token, { image: "ghcr.io/acme/site:2", commitSha: SECOND }))
        .status,
    ).toBe(202);
    const [ci] = (await claim(agentToken)).filter(
      (entry) => entry.command.type === "deployApp",
    );
    expect(ci?.command).toMatchObject({
      source: { kind: "image", image: "ghcr.io/acme/site:2" },
      build: { startCommand: "bun server.ts" },
    });

    const toGit = () =>
      effectsOf(member, "app.change_source", {
        appId,
        source: { kind: "git" },
      });
    expect(await toGit()).toContain(
      `Keep the start command \`bun server.ts\`, set while the app ran images. The earlier \`${railpackStart}\` is dropped`,
    );
    await run(member, "app.update_settings", {
      appId,
      build: { startCommand: "" },
    });
    expect(await toGit()).toContain(
      `Restore the start command \`${railpackStart}\`, which the switch to CI images cleared`,
    );
    await run(member, "app.change_source", { appId, source: { kind: "git" } });
    expect(await buildOf()).toEqual({
      mode: "auto",
      dockerfilePath: "Dockerfile",
      rootDirectory: "apps/site",
      startCommand: railpackStart,
    });
  });

  it("keeps a Dockerfile app's start command for CI images unless asked to clear it", async () => {
    const { db, drizzle } = t.get();
    const { member, server, connection } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "api",
      source: {
        kind: "git",
        connectionId: connection.id,
        repo: "acme/web",
        branch: "main",
      },
      build: { mode: "dockerfile", startCommand: "node dist/server.js" },
      deployNow: false,
    });
    const appId = String(created.id);
    expect(
      await effectsOf(member, "app.change_source", {
        appId,
        source: { kind: "image" },
      }),
    ).toContain(
      'Keep the start command `node dist/server.js`: it replaces the CMD of every CI image. Set startCommand to "clear" to run each image\'s own CMD',
    );
    await run(member, "app.change_source", {
      appId,
      source: { kind: "image", startCommand: "keep" },
    });
    const { App } = mods().schema;
    const [row] = await db
      .select({ build: App.build })
      .from(App)
      .where(drizzle.eq(App.id, appId));
    expect(row?.build).toMatchObject({ startCommand: "node dist/server.js" });
    expect(row?.build).not.toHaveProperty("gitStartCommand");
  });

  it("needs a repository and a branch to switch an image app to git", async () => {
    const { member, server, connection } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "img-to-git",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    await expect(
      run(member, "app.change_source", { appId, source: { kind: "git" } }),
    ).rejects.toThrow(/has no repository yet/);
    await expect(
      run(member, "app.change_source", {
        appId,
        source: { kind: "git", connectionId: connection.id, repo: "acme/web" },
      }),
    ).rejects.toThrow(/Give the branch of acme\/web/);
    const result = await run(member, "app.change_source", {
      appId,
      source: {
        kind: "git",
        connectionId: connection.id,
        repo: "acme/web",
        branch: "main",
      },
    });
    expect(result).toMatchObject({
      sourceMode: "git",
      repo: "acme/web",
      branch: "main",
    });
    expect(await effectsOf(member, "app.deploy", { appId })).toContain(
      "Build and deploy the head of main of acme/web",
    );
  });

  it("ignores GitLab pushes once the app runs CI images", async () => {
    const { db, drizzle } = t.get();
    const { member, server } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "lab",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const token = generateToken("ogl");
    const { App } = mods().schema;
    await db
      .update(App)
      .set({
        sourceMode: "git",
        gitProvider: "gitlab",
        repoId: "77",
        repoFullName: "acme/lab",
        repoCloneUrl: "https://gitlab.test/acme/lab.git",
        branch: "main",
        webhookTokenHash: hashToken(token),
        gitlabHookId: "5",
      })
      .where(drizzle.eq(App.id, appId));
    await run(member, "app.change_source", {
      appId,
      source: { kind: "image" },
    });
    const hooked = await mods().webhooks.handleGitlabWebhook(
      db,
      {
        rawBody: JSON.stringify({
          object_kind: "push",
          ref: "refs/heads/main",
          after: SECOND,
          checkout_sha: SECOND,
          project: { id: 77 },
          commits: [],
        }),
        token,
        event: "Push Hook",
        deliveryId: "gl-image",
      },
      mods().loaded,
    );
    expect(hooked.body).toEqual({ ignored: "the app runs images from CI" });
    expect(await deploymentsOf(appId)).toEqual([]);
  });

  it("keeps CI images waiting while deploy on push is off, and deploys the newest by hand", async () => {
    const { db, drizzle } = t.get();
    const { member, server, agentToken } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "held",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const token = generateToken("odp");
    const { App } = mods().schema;
    await db
      .update(App)
      .set({ deployTokenHash: hashToken(token) })
      .where(drizzle.eq(App.id, appId));
    const pendingOf = async () => {
      const [row] = await db
        .select({ pendingImage: App.pendingImage })
        .from(App)
        .where(drizzle.eq(App.id, appId));
      return row?.pendingImage ?? null;
    };

    expect(
      await effectsOf(member, "app.update_settings", {
        appId,
        deployOnPush: false,
      }),
    ).toEqual([
      "Keep each image CI sends waiting until you deploy it with Deploy or deploy_app",
    ]);
    await run(member, "app.update_settings", { appId, deployOnPush: false });

    const held = await ciCall(token, {
      image: "ghcr.io/acme/held:1",
      commitSha: HEAD,
      message: "First",
    });
    expect(held).toEqual({
      status: 202,
      body: {
        held: true,
        image: "ghcr.io/acme/held:1",
        url: `https://dokkr.test/apps/${appId}`,
      },
    });
    await ciCall(token, {
      image: "ghcr.io/acme/held:2",
      commitSha: SECOND,
      message: "Second",
    });
    expect(await deploymentsOf(appId)).toEqual([]);
    expect(await claim(agentToken)).toEqual([]);
    expect(await pendingOf()).toMatchObject({
      image: "ghcr.io/acme/held:2",
      commitSha: SECOND,
      message: "Second",
    });

    expect((await effectsOf(member, "app.deploy", { appId }))[0]).toBe(
      "Deploy image ghcr.io/acme/held:2 (commit 2222222), which CI sent and which waits for a deploy",
    );
    expect(await run(member, "app.deploy", { appId })).toMatchObject({
      status: "building",
    });
    expect(await pendingOf()).toMatchObject({ image: "ghcr.io/acme/held:2" });
    const [deploy] = await claim(agentToken);
    if (!deploy) throw new Error("No command.");
    expect(deploy.command).toMatchObject({
      source: { kind: "image", image: "ghcr.io/acme/held:2" },
    });
    expect((await deploymentsOf(appId))[0]).toMatchObject({
      trigger: "manual",
      sourceImage: "ghcr.io/acme/held:2",
      commitSha: SECOND,
      commitMessage: "Second",
    });
    const deployedId = (await deploymentsOf(appId))[0]?.id ?? "";
    await report(agentToken, deploy.id, true, `dokkr/held:${deployedId}`);
    expect(await pendingOf()).toBeNull();
    expect((await effectsOf(member, "app.deploy", { appId }))[0]).toBe(
      "Deploy the current image ghcr.io/acme/held:2 (commit 2222222) again",
    );

    // On again: the hook deploys at once and drops an older waiting image.
    await ciCall(token, { image: "ghcr.io/acme/held:3" });
    await run(member, "app.update_settings", { appId, deployOnPush: true });
    expect(await pendingOf()).toMatchObject({ image: "ghcr.io/acme/held:3" });
    expect(await ciCall(token, { image: "ghcr.io/acme/held:4" })).toMatchObject(
      { status: 202, body: { status: "building" } },
    );
    expect(await pendingOf()).toBeNull();
  });

  it("keeps a held CI image until a deploy of it goes live", async () => {
    const { db, drizzle } = t.get();
    const { member, server, agentToken } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "held-retry",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const token = generateToken("odp");
    const { App } = mods().schema;
    await db
      .update(App)
      .set({ deployTokenHash: hashToken(token), deployOnPush: false })
      .where(drizzle.eq(App.id, appId));
    const pendingOf = async () => {
      const [row] = await db
        .select({ pendingImage: App.pendingImage })
        .from(App)
        .where(drizzle.eq(App.id, appId));
      return row?.pendingImage ?? null;
    };
    const deployAndClaim = async () => {
      await run(member, "app.deploy", { appId });
      const command = (await claim(agentToken)).find(
        (entry) => entry.command.type === "deployApp",
      );
      if (!command) throw new Error("No command.");
      return command;
    };

    await ciCall(token, { image: "ghcr.io/acme/retry:1", commitSha: HEAD });
    const first = await deployAndClaim();
    await report(agentToken, first.id, false);
    expect((await deploymentsOf(appId))[0]?.status).toBe("failed");
    expect(await pendingOf()).toMatchObject({ image: "ghcr.io/acme/retry:1" });
    expect((await effectsOf(member, "app.deploy", { appId }))[0]).toBe(
      "Deploy image ghcr.io/acme/retry:1 (commit 1111111), which CI sent and which waits for a deploy",
    );

    // CI sends a newer image while the retry runs. The failed retry keeps the newer one.
    const retry = await deployAndClaim();
    expect(retry.command).toMatchObject({
      source: { kind: "image", image: "ghcr.io/acme/retry:1" },
    });
    await ciCall(token, { image: "ghcr.io/acme/retry:2", commitSha: SECOND });
    await report(agentToken, retry.id, false);
    expect(await pendingOf()).toMatchObject({
      image: "ghcr.io/acme/retry:2",
      commitSha: SECOND,
    });

    // A deploy that goes live keeps a newer image that CI sent meanwhile.
    const second = await deployAndClaim();
    await ciCall(token, { image: "ghcr.io/acme/retry:3" });
    await report(agentToken, second.id, true, "dokkr/retry:2");
    expect((await deploymentsOf(appId))[2]).toMatchObject({
      status: "live",
      sourceImage: "ghcr.io/acme/retry:2",
    });
    expect(await pendingOf()).toMatchObject({ image: "ghcr.io/acme/retry:3" });

    const third = await deployAndClaim();
    await report(agentToken, third.id, true, "dokkr/retry:3");
    expect(await pendingOf()).toBeNull();
    expect((await effectsOf(member, "app.deploy", { appId }))[0]).toBe(
      "Deploy the current image ghcr.io/acme/retry:3 again",
    );
  });

  it("keeps deploying CI images at once for git apps with deploy on push off", async () => {
    const { db, drizzle } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    const created = await createWebApp(member, server.id, connection.id);
    const appId = String(created.id);
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");
    await report(agentToken, first.id, false);
    const token = generateToken("odp");
    const { App } = mods().schema;
    await db
      .update(App)
      .set({ deployTokenHash: hashToken(token), deployOnPush: false })
      .where(drizzle.eq(App.id, appId));
    expect(await ciCall(token, { image: "ghcr.io/acme/web:9" })).toMatchObject({
      status: 202,
      body: { status: "building" },
    });
  });

  it("accepts CI deploys only with the app's deploy token", async () => {
    const { db, drizzle } = t.get();
    const { member, server, agentToken } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "ci-app",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    expect(created.deployment).toBeNull();
    const token = generateToken("odp");
    const { App } = mods().schema;
    await db
      .update(App)
      .set({ deployTokenHash: hashToken(token) })
      .where(drizzle.eq(App.id, appId));
    const call = (
      authorization: string | null,
      body: unknown,
      limit = () => true,
    ) =>
      mods().ciDeploy.handleCiDeploy(
        db,
        { authorization, body, limit },
        { box, now: new Date(), baseUrl: "https://dokkr.test" },
      );
    const body = {
      image: "ghcr.io/acme/ci-app:abc",
      commitSha: HEAD,
      message: "Ship it",
    };
    expect((await call(null, body)).status).toBe(401);
    expect((await call(`Bearer ${generateToken("odp")}`, body)).status).toBe(
      401,
    );
    expect((await call(`Basic ${token}`, body)).status).toBe(401);
    expect((await call(`Bearer ${token}`, body, () => false)).status).toBe(429);
    expect((await call(`Bearer ${token}`, { image: "" })).status).toBe(400);
    const accepted = await call(`Bearer ${token}`, body);
    expect(accepted).toMatchObject({
      status: 202,
      body: { number: 1, status: "building" },
    });
    const [command] = await claim(agentToken);
    expect(command?.command).toMatchObject({
      type: "deployApp",
      source: { kind: "image", image: "ghcr.io/acme/ci-app:abc" },
    });
    const rows = await deploymentsOf(appId);
    expect(rows[0]).toMatchObject({
      trigger: "ci",
      sourceImage: "ghcr.io/acme/ci-app:abc",
    });
  });

  it("deploys several apps with one workspace CI token, only inside its scope", async () => {
    const { db, drizzle } = t.get();
    const { member, server } = await appServerMember();
    const ciTokens = await import("~/features/apps/server/ci-tokens");
    const { AuditEvent } = await import("~/features/audit/server/schema");
    const { App, CiDeployToken } = mods().schema;
    const createApp = async (name: string) =>
      String(
        (
          await run(member, "app.create", {
            serverId: server.id,
            name,
            source: { kind: "image" },
          })
        ).id,
      );
    const apiId = await createApp("ws-api");
    const webId = await createApp("ws-web");
    const heldId = await createApp("ws-held");
    const outsideId = await createApp("ws-outside");
    await db
      .update(App)
      .set({ deployOnPush: false })
      .where(drizzle.eq(App.id, heldId));
    const actor = { type: "user" as const, id: member.user.id, label: null };
    const created = await ciTokens.createCiToken(db, {
      workspaceId: member.workspace.id,
      actor,
      name: "monorepo",
      appIds: [apiId, webId, heldId],
    });
    expect(created.token).toMatch(/^odw_/);
    const [stored] = await db
      .select()
      .from(CiDeployToken)
      .where(drizzle.eq(CiDeployToken.id, created.id));
    expect(stored?.tokenHash).toBe(hashToken(created.token));
    expect(JSON.stringify(stored)).not.toContain(created.token);

    const image = (name: string) => `ghcr.io/acme/${name}:1`;
    // By slug and by ID, in the same CI run.
    expect(
      await ciCall(created.token, { app: "ws-api", image: image("api") }),
    ).toMatchObject({ status: 202, body: { status: "building" } });
    expect(
      await ciCall(created.token, { app: webId, image: image("web") }),
    ).toMatchObject({ status: 202, body: { number: 1 } });
    expect((await deploymentsOf(apiId))[0]?.sourceImage).toBe(image("api"));
    expect((await deploymentsOf(webId))[0]?.sourceImage).toBe(image("web"));

    // A held app only keeps the image, as with its own token.
    expect(
      await ciCall(created.token, { app: "ws-held", image: image("held") }),
    ).toMatchObject({ status: 202, body: { held: true } });
    const [held] = await db
      .select({ pendingImage: App.pendingImage })
      .from(App)
      .where(drizzle.eq(App.id, heldId));
    expect(held?.pendingImage?.image).toBe(image("held"));
    expect(await deploymentsOf(heldId)).toEqual([]);

    // Outside the scope, missing app, or another workspace's app.
    expect(
      await ciCall(created.token, { app: "ws-outside", image: image("x") }),
    ).toMatchObject({ status: 403, body: { error: "app_not_in_scope" } });
    expect(await deploymentsOf(outsideId)).toEqual([]);
    expect((await ciCall(created.token, { image: image("api") })).status).toBe(
      400,
    );
    expect(
      await ciCall(created.token, { app: "nope", image: image("x") }),
    ).toMatchObject({ status: 404, body: { error: "unknown_app" } });
    const other = await appServerMember(String(Number(INSTALLATION) + 1));
    const foreign = await run(other.member, "app.create", {
      serverId: other.server.id,
      name: "ws-api",
      source: { kind: "image" },
    });
    const foreignId = String(foreign.id);
    expect(
      await ciCall(created.token, { app: foreignId, image: image("x") }),
    ).toMatchObject({ status: 404 });
    expect(await deploymentsOf(foreignId)).toEqual([]);
    await expect(
      ciTokens.createCiToken(db, {
        workspaceId: member.workspace.id,
        actor,
        name: "steal",
        appIds: [apiId, foreignId],
      }),
    ).rejects.toThrow("App not found.");
    await expect(
      ciTokens.revokeCiToken(db, {
        workspaceId: other.member.workspace.id,
        actor,
        tokenId: created.id,
      }),
    ).rejects.toThrow("Token not found.");

    // Scope changes apply to the next call.
    await ciTokens.setCiTokenApps(db, {
      workspaceId: member.workspace.id,
      actor,
      tokenId: created.id,
      appIds: [outsideId],
    });
    expect(
      (await ciCall(created.token, { app: "ws-outside", image: image("o") }))
        .status,
    ).toBe(202);
    expect(
      (await ciCall(created.token, { app: "ws-api", image: image("api") }))
        .status,
    ).toBe(403);
    const listed = await ciTokens.listCiTokens(db, member.workspace.id);
    expect(listed.tokens).toEqual([
      expect.objectContaining({ id: created.id, appIds: [outsideId] }),
    ]);
    expect(listed.tokens[0]?.lastUsedAt).toBeInstanceOf(Date);
    expect(JSON.stringify(listed)).not.toContain(stored?.tokenHash ?? "-");

    await ciTokens.revokeCiToken(db, {
      workspaceId: member.workspace.id,
      actor,
      tokenId: created.id,
    });
    expect(
      await ciCall(created.token, { app: "ws-outside", image: image("r") }),
    ).toMatchObject({ status: 401 });
    expect(
      (await ciTokens.listCiTokens(db, member.workspace.id)).tokens,
    ).toEqual([]);

    const events = await db
      .select({ type: AuditEvent.type, details: AuditEvent.details })
      .from(AuditEvent)
      .where(drizzle.eq(AuditEvent.subjectId, created.id));
    expect(events.map((event) => event.type).sort()).toEqual([
      "app.ci_token_apps_changed",
      "app.ci_token_created",
      "app.ci_token_revoked",
    ]);
    expect(JSON.stringify(events)).not.toContain(created.token);
  });

  it("refuses an app token that names another app", async () => {
    const { db, drizzle } = t.get();
    const { member, server } = await appServerMember();
    const { App } = mods().schema;
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "own-app",
      source: { kind: "image" },
    });
    const token = generateToken("odp");
    await db
      .update(App)
      .set({ deployTokenHash: hashToken(token) })
      .where(drizzle.eq(App.id, String(created.id)));
    const body = { image: "ghcr.io/acme/own:1" };
    expect((await ciCall(token, { ...body, app: "someone-else" })).status).toBe(
      400,
    );
    expect((await ciCall(token, { ...body, app: "own-app" })).status).toBe(202);
  });

  it("queues one image prune per server after a deploy goes live or fails", async () => {
    const { db, drizzle } = t.get();
    const { member, server, profile, agentToken } = await appServerMember();
    const { AgentCommand } = mods();
    const prunes = () =>
      db
        .select({ payload: AgentCommand.payload, status: AgentCommand.status })
        .from(AgentCommand)
        .where(
          drizzle.and(
            drizzle.eq(AgentCommand.appServerId, profile.id),
            drizzle.eq(AgentCommand.type, "pruneImages"),
          ),
        );
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "prune-app",
      source: { kind: "image", image: "ghcr.io/acme/prune-app:1" },
    });
    const appId = String(created.id);
    const deployOnce = async (ok: boolean, tag: string) => {
      const deploy = (await claim(agentToken)).find(
        (entry) => entry.command.type === "deployApp",
      );
      if (!deploy) throw new Error("No deploy command.");
      await report(agentToken, deploy.id, ok, `dokkr/prune-app:${tag}`);
    };
    await deployOnce(true, "1");
    expect(await prunes()).toEqual([
      { payload: { type: "pruneImages", keepPerApp: 2 }, status: "pending" },
    ]);

    await run(member, "app.deploy", { appId });
    await deployOnce(true, "2");
    expect(await prunes()).toHaveLength(1);

    await db
      .update(AgentCommand)
      .set({ status: "done" })
      .where(drizzle.eq(AgentCommand.type, "pruneImages"));
    await run(member, "app.deploy", { appId });
    await deployOnce(false, "3");
    expect((await prunes()).map((row) => row.status).sort()).toEqual([
      "done",
      "pending",
    ]);

    await run(member, "app.deploy", { appId });
    await deployOnce(true, "4");
    expect(await prunes()).toHaveLength(2);
  });

  it("stores env vars encrypted, returns only their names, and keeps values out of plans and audit", async () => {
    const { db, drizzle, operations } = t.get();
    const { member, server, agentToken } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "env-app",
      source: { kind: "image", image: "ghcr.io/acme/env-app:1" },
    });
    const appId = String(created.id);
    const [first] = await claim(agentToken);
    if (!first) throw new Error("No command.");
    await report(agentToken, first.id, true, `dokkr/env-app:${appId}`);
    const secret = `sk_live_${randomUUID()}`;
    const ref = randomUUID();
    mods().stash.stashEnvValues(ref, { STRIPE_KEY: secret, MODE: "prod" });
    const planned = await operations.runOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "app.set_env",
        input: { appId, keys: ["STRIPE_KEY", "MODE"], valuesRef: ref },
      },
      mods().deps,
    );
    if (!planned.ok || !("execution" in planned))
      throw new Error("Not executed.");
    expect(planned.execution.ok).toBe(true);
    // The stash gave the values once.
    expect(mods().stash.takeEnvValues(ref)).toBeNull();

    const { AppEnvVar } = mods().schema;
    const rows = await db
      .select()
      .from(AppEnvVar)
      .where(drizzle.eq(AppEnvVar.appId, appId));
    expect(rows.map((row) => row.key).sort()).toEqual(["MODE", "STRIPE_KEY"]);
    expect(JSON.stringify(rows)).not.toContain(secret);
    expect(
      box.decrypt(
        rows.find((row) => row.key === "STRIPE_KEY")?.encryptedValue ?? "",
      ),
    ).toBe(secret);

    const detail = await mods().service.getAppDetail(
      db,
      member.workspace.id,
      appId,
    );
    expect(detail.env.map((entry) => entry)).toEqual([
      expect.objectContaining({ key: "MODE", valueSet: true }),
      expect.objectContaining({ key: "STRIPE_KEY", valueSet: true }),
    ]);
    expect(JSON.stringify(detail)).not.toContain(secret);
    expect(await t.storedText(member.workspace.id)).not.toContain(secret);

    await run(member, "app.deploy", { appId });
    const { AgentCommand } = mods();
    const queued = await db
      .select({ payload: AgentCommand.payload })
      .from(AgentCommand);
    expect(JSON.stringify(queued)).not.toContain(secret);
    const commands = await claim(agentToken);
    const deploy = commands.find((entry) => entry.command.type === "deployApp");
    expect(deploy?.command.env).toMatchObject({
      STRIPE_KEY: secret,
      MODE: "prod",
    });

    // Without the stash (e.g. a replayed input) nothing is set.
    await expect(
      run(member, "app.set_env", {
        appId,
        keys: ["OTHER"],
        valuesRef: randomUUID(),
      }),
    ).rejects.toThrow(/no longer available/);
  });

  it("holds an agent's new app for a person's approval", async () => {
    const { member, server } = await appServerMember();
    const created = await planOf(
      member,
      "app.create",
      { serverId: server.id, name: "agent-app", source: { kind: "image" } },
      "mcp",
    );
    if (!created.ok) throw new Error(created.message);
    expect(created.plan.status).toBe("pending");
  });

  it("holds an agent's replaced, secret and removed env vars and its public ports for a person's approval", async () => {
    const { db, drizzle, operations } = t.get();
    const { member, server } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "guarded-env",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const { setAppEnvTool } = await import("~/features/apps/server/mcp-tools");
    const setAsAgent = async (vars: Record<string, string>) => {
      const output = await setAppEnvTool.run(
        {
          ...t.mcpContext(member),
          actor: { ...t.mcpContext(member).actor, scope: "write" },
          operations: mods().deps,
        },
        { appId, vars },
      );
      return output.data as { status: string; plan: { planId: string } };
    };

    expect((await setAsAgent({ MODE: "prod" })).status).toBe("executed");
    for (const key of ["AUTH_SECRET", "ENCRYPTION_KEYS", "REDIS_URL"]) {
      expect((await setAsAgent({ [key]: "known" })).status).toBe(
        "awaiting_approval",
      );
    }
    const replaced = await setAsAgent({ MODE: "debug" });
    expect(replaced.status).toBe("awaiting_approval");
    for (const [operation, input] of [
      ["app.unset_env", { appId, keys: ["MODE"] }],
      [
        "app.update_settings",
        { appId, publicPorts: [{ port: 7881, protocol: "tcp" }] },
      ],
    ] as const) {
      const planned = await planOf(member, operation, input, "mcp");
      expect(planned).toMatchObject({
        decision: { outcome: "await_approval" },
      });
    }

    const { AppEnvVar } = mods().schema;
    const stored = async () =>
      (
        await db
          .select()
          .from(AppEnvVar)
          .where(drizzle.eq(AppEnvVar.appId, appId))
      ).map((row) => [row.key, box.decrypt(row.encryptedValue)]);
    expect(await stored()).toEqual([["MODE", "prod"]]);

    const { planId } = replaced.plan;
    await operations.approvePlan(db, {
      planId,
      workspace: member.workspace,
      user: member.user,
    });
    const executed = await operations.executePlan(
      db,
      { planId, workspace: member.workspace, actor: member.actor },
      mods().deps,
    );
    expect(executed.ok).toBe(true);
    expect(await stored()).toEqual([["MODE", "debug"]]);
  });

  it("points a domain at the server, regenerates routes, and removes only Soroi Deploy's records", async () => {
    const { db, drizzle, cloud } = t.get();
    const { member, server, profile } = await appServerMember();
    const created = await run(member, "app.create", {
      serverId: server.id,
      name: "site",
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const zone = `site-${Date.now().toString(36)}.com`;
    const domain = `shop.${zone}`;
    const added = await run(member, "app.add_domain", {
      appId,
      domain,
      dns: "dokkr",
    });
    expect(added).toMatchObject({ domain, status: "pending_dns" });

    const zones = await cloud.listResources(db, member.workspace.id, "zone");
    const zoneRow = zones.find((row) => row.name === zone);
    if (!zoneRow) throw new Error("No zone.");
    const { readZoneRecordSets } =
      await import("~/features/dns/server/service");
    const sets = (await readZoneRecordSets(db, zoneRow.id)) ?? [];
    expect(
      sets.find((set) => set.name === "shop" && set.type === "A")?.records,
    ).toEqual([{ value: server.data.ipv4 }]);

    const { AgentCommand } = mods();
    const routeCommands = async () =>
      (
        await db
          .select({ type: AgentCommand.type, payload: AgentCommand.payload })
          .from(AgentCommand)
          .where(drizzle.eq(AgentCommand.appServerId, profile.id))
          .orderBy(AgentCommand.createdAt)
      ).filter((row) => row.type === "applyRoutes");
    expect((await routeCommands()).at(-1)?.payload).toEqual({
      type: "applyRoutes",
      routes: [{ domain, appSlug: "site", port: 3000 }],
    });
    await expect(
      run(member, "app.add_domain", { appId, domain }),
    ).rejects.toThrow(/already routes to an app/);

    await run(member, "app.remove_domain", { appId, domain });
    expect((await routeCommands()).at(-1)?.payload).toEqual({
      type: "applyRoutes",
      routes: [],
    });
    const after = (await readZoneRecordSets(db, zoneRow.id)) ?? [];
    expect(after.find((set) => set.name === "shop")).toBeUndefined();
  });

  it("sets up server, app and first deploy from a repo in one approval", async () => {
    const { db, drizzle, operations, cloud, provider } = t.get();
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
    const { GitConnection, App, AppServer } = mods().schema;
    await db
      .delete(GitConnection)
      .where(
        drizzle.and(
          drizzle.eq(GitConnection.provider, "github"),
          drizzle.eq(GitConnection.externalId, INSTALLATION),
        ),
      );
    const [connection] = await db
      .insert(GitConnection)
      .values({
        workspaceId: member.workspace.id,
        provider: "github",
        externalId: INSTALLATION,
        accountLogin: "acme",
      })
      .returning();
    const connectionId = connection?.id;
    if (!connectionId) throw new Error("No connection.");

    const planned = await operations.planOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "project.setup",
        input: { name: "pilot", app: { connectionId, repo: "acme/web" } },
      },
      mods().deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.decision).toEqual({ outcome: "confirm" });
    expect(planned.plan.steps?.map((step) => step.operation)).toEqual([
      "server.create",
      "app.create",
    ]);
    expect(planned.plan.effects.join("\n")).toMatch(/app server/);
    const approved = await operations.approvePlan(db, {
      planId: planned.plan.id,
      workspace: member.workspace,
      user: member.user,
    });
    expect(approved.ok).toBe(true);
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

    const servers = await cloud.listResources(
      db,
      member.workspace.id,
      "server",
    );
    const serverRow = servers.find((row) => row.name === "pilot");
    if (!serverRow) throw new Error("No server.");
    const [profile] = await db
      .select()
      .from(AppServer)
      .where(drizzle.eq(AppServer.serverResourceId, serverRow.id));
    expect(profile?.status).toBe("provisioning");
    const firewalls = await cloud.listResources(
      db,
      member.workspace.id,
      "firewall",
    );
    expect(firewalls.map((row) => row.name).sort()).toEqual(["default", "web"]);
    const [app] = await db
      .select()
      .from(App)
      .where(drizzle.eq(App.workspaceId, member.workspace.id));
    expect(app).toMatchObject({
      name: "pilot",
      serverResourceId: serverRow.id,
      repoFullName: "acme/web",
    });
    const rows = await deploymentsOf(app?.id ?? "");
    expect(rows.map((row) => [row.commitSha, row.status])).toEqual([
      [HEAD, "building"],
    ]);
  });

  it("records new SSH logins, changed security files and a silent agent", async () => {
    const { db, drizzle } = t.get();
    const { member, server, profile, agentToken, connection } =
      await appServerMember();
    const { AuditEvent } = await import("~/features/audit/server/schema");
    const { alertSilentAgents } =
      await import("~/features/apps/server/host-security");
    const { AppServer } = mods().schema;
    const events = async () =>
      (
        await db
          .select({ type: AuditEvent.type, details: AuditEvent.details })
          .from(AuditEvent)
          .where(
            drizzle.and(
              drizzle.eq(AuditEvent.workspaceId, member.workspace.id),
              drizzle.eq(AuditEvent.subjectId, server.id),
            ),
          )
          .orderBy(AuditEvent.createdAt)
      ).filter((event) => event.type !== "agent.connected");
    const login = {
      at: new Date(Date.now() - 60_000).toISOString(),
      user: "root",
      from: "203.0.113.7",
      method: "publickey",
      key: "ED25519 SHA256:abc123",
    };
    const keys = "/root/.ssh/authorized_keys";

    await poll(agentToken, [], {
      security: { sshLogins: [login], files: { [keys]: "a".repeat(64) } },
    });
    await poll(agentToken, [], {
      security: {
        sshLogins: [login],
        files: {
          [keys]: "b".repeat(64),
          "/etc/ssh/sshd_config": "c".repeat(64),
        },
      },
    });
    expect(await events()).toEqual([
      {
        type: "server.ssh_login",
        details: { ...login, reason: "with a new key" },
      },
      {
        type: "server.security_files_changed",
        details: { changed: [keys], added: ["/etc/ssh/sshd_config"] },
      },
    ]);

    const lastHeartbeatAt = new Date(Date.now() - 11 * 60_000);
    await db
      .update(AppServer)
      .set({ lastHeartbeatAt })
      .where(drizzle.eq(AppServer.id, profile.id));
    await alertSilentAgents(db, new Date());
    await alertSilentAgents(db, new Date());
    await poll(agentToken);
    expect((await events()).slice(2).map((event) => event.type)).toEqual([
      "agent.disconnected",
      "agent.reconnected",
    ]);
    expect((await events()).at(-1)?.details).toEqual({
      silentSince: lastHeartbeatAt.toISOString(),
    });

    await createWebApp(member, server.id, connection.id);
    const { loadAlertContext } =
      await import("~/features/audit/server/alert-email");
    const context = await loadAlertContext(db, {
      workspaceId: member.workspace.id,
      actorType: "user",
      actorId: member.user.id,
      type: "agent.disconnected",
      subjectType: "server",
      subjectId: server.id,
      subjectLabel: server.name,
    });
    expect(context.apps.map((app) => app.name)).toEqual(["web"]);
    expect(context).toMatchObject({
      workspaceName: member.workspace.name,
      serverIp: server.data.ipv4,
    });
  });

  it("summarises a server's apps with live usage", async () => {
    const { db } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    await createWebApp(member, server.id, connection.id);
    await poll(agentToken);
    const summary = await mods().service.getServerAppsSummary(
      db,
      member.workspace,
      server.id,
      mods().serverDeps,
    );
    expect(summary.appServer).toBe(true);
    expect(summary.apps[0]).toMatchObject({
      slug: "web",
      live: { cpuPercent: 12 },
    });
    expect(summary.advice).toEqual([
      expect.objectContaining({ kind: "collecting" }),
    ]);
  });

  it("suggests app limits from 7 days of samples, only to the app's workspace", async () => {
    const { db, drizzle } = t.get();
    const { member, server, connection } = await appServerMember();
    await createWebApp(member, server.id, connection.id);
    const { AppServer, AppServerMetricSample } = mods().schema;
    const [profile] = await db
      .select({ id: AppServer.id })
      .from(AppServer)
      .where(drizzle.eq(AppServer.serverResourceId, server.id));
    if (!profile) throw new Error("No app server.");
    const now = new Date();
    await db.insert(AppServerMetricSample).values(
      Array.from({ length: 48 * 12 }, (_, index) => ({
        appServerId: profile.id,
        at: new Date(now.getTime() - index * 5 * 60 * 1000),
        cpuPercent: 90,
        memoryUsedBytes: 3.6e9,
        memoryTotalBytes: 4e9,
        apps: [
          { appSlug: "web", cpuPercent: 2, memoryBytes: 50 * 1024 * 1024 },
        ],
      })),
    );
    const { getLimitSuggestions } = mods().service;
    // A new app is auto: it has no limit to tune.
    expect(
      (await getLimitSuggestions(db, member.workspace.id, now)).apps,
    ).toEqual([]);
    const { App } = mods().schema;
    await db
      .update(App)
      .set({ resourceMode: "reserved" })
      .where(drizzle.eq(App.workspaceId, member.workspace.id));
    const suggestions = await getLimitSuggestions(db, member.workspace.id, now);
    expect(suggestions.apps).toHaveLength(1);
    expect(suggestions.apps[0]?.memory).toMatchObject({
      direction: "lower",
      suggested: 256,
    });
    expect(suggestions.apps[0]?.cpu).toBeNull();
    expect(suggestions.servers.map((entry) => entry.kind)).toEqual([
      "cpu",
      "memory",
    ]);
    const other = await t.createMember();
    expect(await getLimitSuggestions(db, other.workspace.id, now)).toEqual({
      apps: [],
      servers: [],
    });
  });

  it("keeps the disk in metrics samples and returns disk and memory history with the last report", async () => {
    const { db, drizzle } = t.get();
    const { member, server, profile, agentToken } = await appServerMember();
    const { AppServerMetricSample } = mods().schema;
    const { getLatestHostReadings, getServerHostHistory } = mods().service;
    const now = Date.now();
    await db.insert(AppServerMetricSample).values([
      {
        appServerId: profile.id,
        at: new Date(now - 3 * 60 * 60 * 1000),
        cpuPercent: 1,
        memoryUsedBytes: 1.5e9,
        memoryTotalBytes: 4e9,
        apps: [],
      },
      {
        appServerId: profile.id,
        at: new Date(now - 2 * 60 * 60 * 1000),
        cpuPercent: 1,
        memoryUsedBytes: 2e9,
        memoryTotalBytes: 4e9,
        diskUsedBytes: 5e8,
        diskTotalBytes: 4e10,
        diskFreeBytes: 3e10,
        apps: [],
      },
    ]);
    await poll(agentToken);
    const [sampled] = await db
      .select({
        usedBytes: AppServerMetricSample.diskUsedBytes,
        totalBytes: AppServerMetricSample.diskTotalBytes,
        freeBytes: AppServerMetricSample.diskFreeBytes,
      })
      .from(AppServerMetricSample)
      .where(drizzle.eq(AppServerMetricSample.appServerId, profile.id))
      .orderBy(drizzle.desc(AppServerMetricSample.at))
      .limit(1);
    expect(sampled).toEqual({
      usedBytes: 1e9,
      totalBytes: 4e10,
      freeBytes: null,
    });

    const day = await getServerHostHistory(
      db,
      member.workspace.id,
      server.id,
      new Date(now - 24 * 60 * 60 * 1000),
    );
    expect(day?.disk.map((reading) => reading.usedBytes)).toEqual([5e8, 1e9]);
    expect(day?.disk[0]).toMatchObject({ totalBytes: 4e10, freeBytes: 3e10 });
    // Samples from before Dokkr kept the disk still have memory.
    expect(day?.memory.map((reading) => reading.usedBytes)).toEqual([
      1.5e9, 2e9, 1e9,
    ]);
    expect(day?.memory[0]?.totalBytes).toBe(4e9);
    const hour = await getServerHostHistory(
      db,
      member.workspace.id,
      server.id,
      new Date(now - 60 * 60 * 1000),
    );
    expect(hour?.disk.map((reading) => reading.usedBytes)).toEqual([1e9]);
    expect(hour?.memory.map((reading) => reading.usedBytes)).toEqual([1e9]);
    const latest = await getLatestHostReadings(
      db,
      member.workspace.id,
      server.id,
    );
    expect(latest.disk).toMatchObject({
      usedBytes: 1e9,
      totalBytes: 4e10,
      freeBytes: null,
    });
    expect(latest.memory).toMatchObject({ usedBytes: 1e9, totalBytes: 4e9 });

    const other = await t.createMember();
    expect(
      await getServerHostHistory(
        db,
        other.workspace.id,
        server.id,
        new Date(0),
      ),
    ).toBeNull();
    expect(
      await getLatestHostReadings(db, other.workspace.id, server.id),
    ).toEqual({ disk: null, memory: null });
  });

  it("shows the workspace's stack and newest deploys for Home", async () => {
    const { db } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    await createWebApp(member, server.id, connection.id);
    await poll(agentToken);
    const { getStackOverview, listRecentDeployments } =
      await import("~/features/apps/server/stack-overview");
    const stack = await getStackOverview(db, member.workspace.id);
    expect(stack.servers.map((entry) => entry.id)).toEqual([server.id]);
    expect(stack.servers[0]?.appServer).toMatchObject({
      cpuPercent: 40,
      memoryPercent: 25,
      memoryUsedBytes: 1e9,
      memoryTotalBytes: 4e9,
    });
    expect(stack.servers[0]?.sharedPostgres).toBeNull();
    expect(stack.apps.map((app) => app.slug)).toEqual(["web"]);
    expect(stack.databases).toEqual([]);
    expect(stack.zones).toEqual([]);
    expect(stack.volumes).toEqual([]);
    expect(stack.storageBoxes).toEqual([]);
    const recent = await listRecentDeployments(db, member.workspace.id);
    expect(recent).toEqual([
      expect.objectContaining({ appName: "web", number: 1 }),
    ]);
    const other = await t.createMember();
    expect(await listRecentDeployments(db, other.workspace.id)).toEqual([]);
  });

  it("lists a server's deploys inside a time window for chart markers", async () => {
    const { db } = t.get();
    const { member, server, agentToken, connection } = await appServerMember();
    await createWebApp(member, server.id, connection.id);
    await claim(agentToken);
    const { listServerDeployments } =
      await import("~/features/apps/server/service");
    const hourAgo = new Date(Date.now() - 3_600_000);
    const listed = await listServerDeployments(
      db,
      member.workspace.id,
      server.id,
      hourAgo,
    );
    expect(listed).toEqual([
      expect.objectContaining({
        appName: "web",
        number: 1,
        status: "building",
      }),
    ]);
    expect(listed[0]?.startedAt).toBeInstanceOf(Date);
    const later = new Date(Date.now() + 3_600_000);
    expect(
      await listServerDeployments(db, member.workspace.id, server.id, later),
    ).toEqual([]);
    const other = await t.createMember();
    expect(
      await listServerDeployments(db, other.workspace.id, server.id, hourAgo),
    ).toEqual([]);
  });
});
