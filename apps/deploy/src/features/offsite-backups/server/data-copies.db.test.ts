import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HOST_PROTOCOL_VERSION } from "~/features/apps/host-protocol";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import { createEncryption } from "~/platform/encryption";

const databaseUrl = process.env.TEST_DATABASE_URL;

const box = createEncryption([`v1:${Buffer.alloc(32, 9).toString("base64")}`]);
const PASSPHRASE = "data-copy-passphrase-marker-0123456789";
const SECRET_KEY = "data-copy-secret-key-marker";
const config = {
  s3: {
    endpoint: "https://fsn1.your-objectstorage.com",
    region: "fsn1",
    accessKey: "AKTEST",
    secretKey: SECRET_KEY,
    uriStyle: "host" as const,
  },
  bucket: "dokkr-test-backups",
  passphrase: PASSPHRASE,
};

describe.skipIf(!databaseUrl)("locked copies of app folders (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  let m: Awaited<ReturnType<typeof load>> | null = null;
  const appIds: string[] = [];
  const serverIds: string[] = [];

  async function load() {
    const service = await import("~/features/offsite-backups/server/service");
    const { OffsiteDataCopy } =
      await import("~/features/offsite-backups/server/schema");
    const { App, AppMove, AppServer, Deployment } =
      await import("~/features/apps/server/schema");
    const { AgentCommand } = await import("~/features/databases/server/schema");
    const { claimCommandRows } =
      await import("~/features/databases/server/agent-commands");
    const { heldBackTypes } = await import("~/features/apps/server/host-agent");
    const { openHostCommand } =
      await import("~/features/apps/server/host-commands");
    const { listAppDataCopiesTool } =
      await import("~/features/offsite-backups/server/mcp-tools");
    return {
      service,
      OffsiteDataCopy,
      App,
      AppMove,
      AppServer,
      Deployment,
      AgentCommand,
      claimCommandRows,
      heldBackTypes,
      openHostCommand,
      listAppDataCopiesTool,
    };
  }

  function get() {
    if (!m) throw new Error("Not loaded.");
    return m;
  }

  async function createServer(
    member: Awaited<ReturnType<typeof t.createMember>>,
    options: { hostProtocol: number | null; status?: "ready" | "provisioning" },
  ) {
    const { db } = t.get();
    const resource = await t.createServer(
      member,
      `apps-${Math.random().toString(36).slice(2, 8)}`,
    );
    const [server] = await db
      .insert(get().AppServer)
      .values({
        workspaceId: member.workspace.id,
        serverResourceId: resource.id,
        status: options.status ?? "ready",
        hostProtocol: options.hostProtocol,
      })
      .returning();
    if (!server) throw new Error("No app server.");
    serverIds.push(server.id);
    return server;
  }

  // An app on the server. deployed: it has a live deployment, so its volume exists.
  async function createApp(
    member: Awaited<ReturnType<typeof t.createMember>>,
    serverId: string,
    slug: string,
    options: { dataPath: string | null; deployed: boolean },
  ) {
    const { db, drizzle } = t.get();
    const { App, Deployment } = get();
    const [app] = await db
      .insert(App)
      .values({
        workspaceId: member.workspace.id,
        name: slug,
        slug,
        appServerId: serverId,
        sourceMode: "image",
        port: 3000,
        memoryMb: 256,
        cpus: 0.5,
        healthCheckPath: "/",
        dataPath: options.dataPath,
        build: {
          mode: "auto",
          dockerfilePath: "Dockerfile",
          rootDirectory: ".",
        },
      })
      .returning();
    if (!app) throw new Error("No app.");
    appIds.push(app.id);
    if (options.deployed) {
      const [deployment] = await db
        .insert(Deployment)
        .values({
          appId: app.id,
          workspaceId: member.workspace.id,
          number: 1,
          trigger: "manual",
          sourceKind: "image",
          commitSha: "3f9a1c2".padEnd(40, "0"),
        })
        .returning();
      if (!deployment) throw new Error("No deployment.");
      await db
        .update(App)
        .set({ currentDeploymentId: deployment.id })
        .where(drizzle.eq(App.id, app.id));
    }
    return app;
  }

  function rowsOf(appId: string) {
    const { db, drizzle } = t.get();
    const { OffsiteDataCopy } = get();
    return db
      .select()
      .from(OffsiteDataCopy)
      .where(drizzle.eq(OffsiteDataCopy.appId, appId))
      .orderBy(OffsiteDataCopy.createdAt);
  }

  function commandsOf(appServerId: string) {
    const { db, drizzle } = t.get();
    const { AgentCommand } = get();
    return db
      .select()
      .from(AgentCommand)
      .where(
        drizzle.and(
          drizzle.eq(AgentCommand.appServerId, appServerId),
          drizzle.eq(AgentCommand.type, "uploadAppData"),
        ),
      )
      .orderBy(AgentCommand.createdAt);
  }

  const night = (iso: string, ids: string[]) => ({
    config,
    now: new Date(iso),
    box,
    appIds: ids,
  });

  beforeAll(async () => {
    m = await load();
  });

  afterAll(async () => {
    if (!m) return;
    const { db, drizzle } = t.get();
    if (appIds.length > 0) {
      await db
        .delete(m.OffsiteDataCopy)
        .where(drizzle.inArray(m.OffsiteDataCopy.appId, appIds));
    }
    if (serverIds.length > 0) {
      await db
        .delete(m.AgentCommand)
        .where(drizzle.inArray(m.AgentCommand.appServerId, serverIds));
    }
  });

  it("queues one sealed command per server for deployed apps with a persistent folder, once a night", async () => {
    const { db } = t.get();
    const { service, claimCommandRows, heldBackTypes, openHostCommand } = get();
    const member = await t.createMember();
    const server = await createServer(member, { hostProtocol: 7 });
    const errors = await createApp(member, server.id, "errors", {
      dataPath: "/data",
      deployed: true,
    });
    const git = await createApp(member, server.id, "git", {
      dataPath: "/data",
      deployed: true,
    });
    const web = await createApp(member, server.id, "web", {
      dataPath: null,
      deployed: true,
    });
    const fresh = await createApp(member, server.id, "fresh", {
      dataPath: "/data",
      deployed: false,
    });
    const starting = await createServer(member, {
      hostProtocol: 7,
      status: "provisioning",
    });
    const waiting = await createApp(member, starting.id, "waiting", {
      dataPath: "/data",
      deployed: true,
    });
    // A moving app is stopped and its folder travels with the move.
    const moving = await createApp(member, server.id, "moving", {
      dataPath: "/data",
      deployed: true,
    });
    await db.insert(get().AppMove).values({
      workspaceId: member.workspace.id,
      appId: moving.id,
      planId: crypto.randomUUID(),
      actor: { type: "system" },
      status: "running",
      phase: "export",
      phases: ["stop_source", "export"],
      phaseStartedAt: new Date("2031-03-10T01:00:00Z"),
      volume: true,
    });
    const ids = [errors.id, git.id, web.id, fresh.id, waiting.id, moving.id];

    expect(
      await service.queueNightlyDataCopies(
        db,
        night("2031-03-10T01:30:00Z", ids),
      ),
    ).toBe(2);
    const [command] = await commandsOf(server.id);
    expect(await commandsOf(server.id)).toHaveLength(1);
    expect(await commandsOf(starting.id)).toEqual([]);
    for (const app of [web, fresh, waiting, moving]) {
      expect(await rowsOf(app.id)).toEqual([]);
    }
    expect(await rowsOf(errors.id)).toEqual([
      expect.objectContaining({
        status: "queued",
        appSlug: "errors",
        appServerId: server.id,
        workspaceId: member.workspace.id,
        commandId: command?.id,
        objectKey: `data/${server.id}/errors/2031-03-10T0130.tar.gpg`,
      }),
    ]);

    // The queue holds only ciphertext: no URL, signature, passphrase or storage key.
    const stored = JSON.stringify(command?.payload);
    expect(stored).not.toContain(PASSPHRASE);
    expect(stored).not.toContain("X-Amz-Signature");
    expect(stored).not.toContain("objectstorage");
    expect(stored).not.toContain(SECRET_KEY);
    const opened = openHostCommand(command?.payload ?? {}, box, null);
    expect(opened).toMatchObject({
      type: "uploadAppData",
      passphrase: PASSPHRASE,
      maxBytes: 4 * 1024 ** 3,
    });
    if (opened.type !== "uploadAppData") throw new Error("Wrong command.");
    expect(opened.copies.map((copy) => copy.appSlug)).toEqual([
      "errors",
      "git",
    ]);
    const url = new URL(opened.copies[0]?.url ?? "");
    expect(url.host).toBe("dokkr-test-backups.fsn1.your-objectstorage.com");
    expect(url.pathname).toBe(
      `/data/${server.id}/errors/2031-03-10T0130.tar.gpg`,
    );
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
    expect(JSON.stringify(opened)).not.toContain(SECRET_KEY);

    // An agent on host protocol 6 cannot parse it, so it stays queued for that agent.
    const target = { appServerId: server.id };
    const now = new Date("2031-03-10T01:31:00Z");
    expect(
      await claimCommandRows(db, {
        target,
        running: [],
        now,
        skipTypes: heldBackTypes(6),
      }),
    ).toEqual([]);
    const claimed = await claimCommandRows(db, {
      target,
      running: [],
      now,
      skipTypes: heldBackTypes(HOST_PROTOCOL_VERSION),
    });
    expect(claimed.map((row) => row.id)).toContain(command?.id);

    // Later the same night: nothing new. The next night: a new copy.
    expect(
      await service.queueNightlyDataCopies(
        db,
        night("2031-03-10T23:45:00Z", ids),
      ),
    ).toBe(0);
    expect(
      await service.queueNightlyDataCopies(
        db,
        night("2031-03-11T01:15:00Z", ids),
      ),
    ).toBe(2);
    expect(await commandsOf(server.id)).toHaveLength(2);
  });

  it("records a skipped row instead of a command for a server whose agent is too old", async () => {
    const { db } = t.get();
    const { service } = get();
    const member = await t.createMember();
    const server = await createServer(member, { hostProtocol: 6 });
    const app = await createApp(member, server.id, "errors", {
      dataPath: "/data",
      deployed: true,
    });
    expect(
      await service.queueNightlyDataCopies(
        db,
        night("2031-03-10T01:30:00Z", [app.id]),
      ),
    ).toBe(0);
    expect(await commandsOf(server.id)).toEqual([]);
    expect(await rowsOf(app.id)).toEqual([
      expect.objectContaining({
        status: "skipped",
        commandId: null,
        error: expect.stringContaining("too old") as string,
      }),
    ]);
  });

  it("settles each copy from the agent's answer, only for that command and server", async () => {
    const { db } = t.get();
    const { service } = get();
    const member = await t.createMember();
    const server = await createServer(member, { hostProtocol: 7 });
    const other = await createServer(member, { hostProtocol: 7 });
    const apps = await Promise.all(
      ["errors", "git", "huge", "quiet"].map((slug) =>
        createApp(member, server.id, slug, {
          dataPath: "/data",
          deployed: true,
        }),
      ),
    );
    const ids = apps.map((app) => app.id);
    await service.queueNightlyDataCopies(
      db,
      night("2031-04-02T01:30:00Z", ids),
    );
    const [command] = await commandsOf(server.id);
    if (!command) throw new Error("No command.");
    const output = {
      kind: "appDataCopies",
      copies: [
        {
          appSlug: "errors",
          status: "uploaded",
          sizeBytes: 52_428_800,
          error: null,
        },
        {
          appSlug: "git",
          status: "failed",
          sizeBytes: 0,
          error: "The upload answered 403.",
        },
        {
          appSlug: "huge",
          status: "skipped",
          sizeBytes: 6 * 1024 ** 3,
          error:
            "The folder is 6.0 GB, over the 4.0 GB limit of locked copies.",
        },
      ],
    };
    const finished = new Date("2031-04-02T01:40:00Z");

    // Another server's agent cannot settle these rows, even with the right command ID.
    await service.recordDataCopyResults(db, {
      commandId: command.id,
      appServerId: other.id,
      ok: true,
      error: null,
      output,
      now: finished,
    });
    expect((await rowsOf(ids[0] ?? ""))[0]?.status).toBe("queued");

    await service.recordDataCopyResults(db, {
      commandId: command.id,
      appServerId: server.id,
      ok: true,
      error: null,
      output,
      now: finished,
    });
    const statuses = await Promise.all(
      ids.map(async (id) => {
        const [row] = await rowsOf(id);
        return [row?.status, row?.sizeBytes, row?.error];
      }),
    );
    expect(statuses).toEqual([
      ["uploaded", 52_428_800, null],
      ["failed", null, "The upload answered 403."],
      [
        "skipped",
        6 * 1024 ** 3,
        "The folder is 6.0 GB, over the 4.0 GB limit of locked copies.",
      ],
      ["failed", null, "The server did not report this copy."],
    ]);

    // The app page: the newest attempt and the copy still locked in the bucket.
    const page = await service.dataCopiesForApp(db, {
      workspaceId: member.workspace.id,
      appId: apps[0]?.id ?? "",
      now: new Date("2031-04-10T12:00:00Z"),
    });
    expect(page).toEqual({
      latest: {
        status: "uploaded",
        at: new Date("2031-04-02T01:30:00Z"),
        error: null,
        sizeBytes: 52_428_800,
      },
      copies: [
        {
          objectKey: `data/${server.id}/errors/2031-04-02T0130.tar.gpg`,
          at: finished,
          sizeBytes: 52_428_800,
          lockedUntil: new Date("2031-05-02T01:30:00Z"),
        },
      ],
    });
    // Another workspace sees nothing, and copies past the retention drop off the page.
    const stranger = await t.createMember();
    expect(
      await service.dataCopiesForApp(db, {
        workspaceId: stranger.workspace.id,
        appId: apps[0]?.id ?? "",
        now: new Date("2031-04-10T12:00:00Z"),
      }),
    ).toEqual({ latest: null, copies: [] });
    expect(
      (
        await service.dataCopiesForApp(db, {
          workspaceId: member.workspace.id,
          appId: apps[0]?.id ?? "",
          now: new Date("2031-05-20T12:00:00Z"),
        })
      ).copies,
    ).toEqual([]);

    // The MCP tool lists the workspace's copies with their keys and lock dates, no secrets.
    const listed = await service.listDataCopies(db, {
      workspaceId: member.workspace.id,
      now: new Date("2031-04-10T12:00:00Z"),
    });
    const tool = await get().listAppDataCopiesTool.run(
      { db, workspace: { id: stranger.workspace.id } } as never,
      {},
    );
    expect(tool.data).toEqual([]);
    expect(listed.map((row) => [row.appSlug, row.status])).toEqual(
      expect.arrayContaining([
        ["errors", "uploaded"],
        ["git", "failed"],
      ]),
    );
    expect(listed.find((row) => row.appSlug === "errors")?.lockedUntil).toBe(
      "2031-05-02T01:30:00.000Z",
    );
    expect(JSON.stringify(listed)).not.toContain(PASSPHRASE);
  });

  it("fails every copy of a failed command, and copies whose server never answers, and alerts on them and on skipped ones", async () => {
    const { db } = t.get();
    const { service } = get();
    const member = await t.createMember();
    const server = await createServer(member, { hostProtocol: 7 });
    const app = await createApp(member, server.id, "errors", {
      dataPath: "/data",
      deployed: true,
    });
    await service.queueNightlyDataCopies(
      db,
      night("2031-06-01T01:30:00Z", [app.id]),
    );
    const [command] = await commandsOf(server.id);
    await service.recordDataCopyResults(db, {
      commandId: command?.id ?? "",
      appServerId: server.id,
      ok: false,
      error: "The agent restarted.",
      output: { kind: "none" },
      now: new Date("2031-06-01T02:00:00Z"),
    });
    expect((await rowsOf(app.id))[0]).toMatchObject({
      status: "failed",
      error: "The agent restarted.",
    });

    await service.queueNightlyDataCopies(
      db,
      night("2031-06-02T01:30:00Z", [app.id]),
    );
    const oldServer = await createServer(member, { hostProtocol: 6 });
    const skipped = await createApp(member, oldServer.id, "mail", {
      dataPath: "/data",
      deployed: true,
    });
    await service.queueNightlyDataCopies(
      db,
      night("2031-06-02T01:30:00Z", [skipped.id]),
    );
    await service.failStaleDataCopies(db, new Date("2031-06-02T05:00:00Z"));
    expect((await rowsOf(app.id))[1]?.status).toBe("queued");
    await service.failStaleDataCopies(db, new Date("2031-06-02T10:00:00Z"));
    expect((await rowsOf(app.id))[1]).toMatchObject({
      status: "failed",
      error: "The server did not answer. Is it running?",
    });

    const startedAt = new Date();
    const at = new Date("2031-06-02T10:15:00Z");
    expect(await service.reportFailedCopies(db, at)).toBeGreaterThan(0);
    expect(await service.reportFailedCopies(db, at)).toBe(0);
    const { AuditEvent } = await import("~/features/audit/server/schema");
    const drizzle = await import("drizzle-orm");
    const events = await db
      .delete(AuditEvent)
      .where(
        drizzle.and(
          drizzle.eq(AuditEvent.type, "offsite.copies_failed"),
          drizzle.gte(AuditEvent.createdAt, startedAt),
        ),
      )
      .returning({ details: AuditEvent.details });
    expect(events).toHaveLength(1);
    expect(events[0]?.details?.copies).toContain(
      "folder of errors: The server did not answer. Is it running?",
    );
    expect(events[0]?.details?.copies).toContainEqual(
      expect.stringContaining("folder of mail: The server's agent is too old"),
    );
  });
});
