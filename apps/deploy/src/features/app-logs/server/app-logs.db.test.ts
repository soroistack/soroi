import { randomUUID } from "node:crypto";
import type { AppLogRequest } from "~/features/apps/host-protocol";
import { beforeAll, describe, expect, it } from "vitest";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";

const databaseUrl = process.env.TEST_DATABASE_URL;

type Line = AppLogRequest["batches"][number]["lines"][number];

function line(
  text: string,
  at: string,
  stream: Line["stream"] = "stdout",
): Line {
  return { at, stream, text };
}

describe.skipIf(!databaseUrl)("app logs (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  let m: Awaited<ReturnType<typeof load>> | null = null;

  async function load() {
    const ingest = await import("~/features/app-logs/server/ingest");
    const service = await import("~/features/app-logs/server/service");
    const { AppLogLine, AppLogBatch } =
      await import("~/features/app-logs/server/schema");
    const { App, AppServer, Deployment } =
      await import("~/features/apps/server/schema");
    return {
      ...ingest,
      ...service,
      AppLogLine,
      AppLogBatch,
      App,
      AppServer,
      Deployment,
    };
  }

  function get() {
    if (!m) throw new Error("Not loaded.");
    return m;
  }

  // A member with one app server and one app on it, plus a deployment of that app.
  async function createApp(slug = "shop") {
    const { db } = t.get();
    const { App, AppServer, Deployment } = get();
    const member = await t.createMember();
    const resource = await t.createServer(member, `apps-${slug}`);
    const [server] = await db
      .insert(AppServer)
      .values({
        workspaceId: member.workspace.id,
        serverResourceId: resource.id,
        status: "ready",
      })
      .returning();
    if (!server) throw new Error("No app server.");
    const [app] = await db
      .insert(App)
      .values({
        workspaceId: member.workspace.id,
        name: slug,
        slug,
        appServerId: server.id,
        sourceMode: "image",
        port: 3000,
        memoryMb: 256,
        cpus: 0.5,
        healthCheckPath: "/",
        build: {
          mode: "auto",
          dockerfilePath: "Dockerfile",
          rootDirectory: ".",
        },
      })
      .returning();
    if (!app) throw new Error("No app.");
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
    return { member, server, app, deployment };
  }

  function post(
    server: { id: string },
    batches: Omit<AppLogRequest["batches"][number], "batchId">[],
    batchId: string = randomUUID(),
  ) {
    const { db } = t.get();
    const full = batches.map((batch, index) => ({
      ...batch,
      batchId: index === 0 ? batchId : randomUUID(),
    }));
    return get().ingestAppLogs(db, {
      server: server as never,
      body: { batches: full },
    });
  }

  beforeAll(async () => {
    m = await load();
  });

  it("stores lines once, with levels and the deployment", async () => {
    const { db } = t.get();
    const { AppLogLine, listAppLogs, levelsOf } = get();
    const { member, server, app, deployment } = await createApp();
    const batchId = randomUUID();
    const batch = {
      appSlug: "shop",
      deploymentId: deployment.id,
      lines: [
        line("Listening on :3000", "2026-11-23T12:00:00.000000001Z"),
        line(
          "TypeError: x is undefined",
          "2026-11-23T12:00:01.000000000Z",
          "stderr",
        ),
        line(
          "    at handler (/app/index.js:3:9)",
          "2026-11-23T12:00:01.1Z",
          "stderr",
        ),
        {
          ...line(
            "The app crashed with exit code 1.",
            "2026-11-23T12:00:02Z",
            "dokkr",
          ),
          level: "error" as const,
        },
      ],
    };
    expect(await post(server, [batch], batchId)).toEqual({
      ok: true,
      stored: 4,
    });
    expect(await post(server, [batch], batchId)).toEqual({
      ok: true,
      stored: 0,
    });

    const rows = await db
      .select()
      .from(AppLogLine)
      .where(t.get().drizzle.eq(AppLogLine.appId, app.id));
    expect(
      rows.map((row) => [row.stream, row.level, row.deploymentId]),
    ).toEqual([
      ["stdout", null, deployment.id],
      ["stderr", "error", deployment.id],
      ["stderr", "error", deployment.id],
      ["dokkr", "error", deployment.id],
    ]);
    expect(levelsOf(batch.lines)).toEqual([null, "error", "error", "error"]);

    const page = await listAppLogs(db, member.workspace.id, { appId: app.id });
    expect(page.lines.map((entry) => entry.text)[0]).toBe(
      "The app crashed with exit code 1.",
    );
    expect(page.versions).toEqual([
      expect.objectContaining({
        id: deployment.id,
        commitSha: deployment.commitSha,
      }),
    ]);
  });

  it("drops lines for apps on other servers and refuses a bad body", async () => {
    const { server } = await createApp("blog");
    const other = await createApp("blog");
    // "blog" exists on both servers. Each server's agent reaches only its own.
    expect(
      await post(server, [
        {
          appSlug: "nope",
          deploymentId: null,
          lines: [line("x", "2026-11-23T12:00:00Z")],
        },
      ]),
    ).toEqual({ ok: true, stored: 0 });
    // A deployment of the other server's app is not this app's, so the line keeps none.
    const result = await post(server, [
      {
        appSlug: "blog",
        deploymentId: other.deployment.id,
        lines: [line("hello", "2026-11-23T12:00:00Z")],
      },
    ]);
    expect(result).toEqual({ ok: true, stored: 1 });
    const { db } = t.get();
    const { AppLogLine } = get();
    const [row] = await db
      .select()
      .from(AppLogLine)
      .where(t.get().drizzle.eq(AppLogLine.text, "hello"));
    expect(row?.deploymentId).toBeNull();
    expect(
      await get().ingestAppLogs(db, {
        server,
        body: { batches: [] },
      }),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it("pages back in time and filters by text, level and stream", async () => {
    const { db } = t.get();
    const { listAppLogs } = get();
    const { member, server, app } = await createApp("api");
    await post(server, [
      {
        appSlug: "api",
        deploymentId: null,
        lines: [
          line("GET /a 200", "2026-11-23T12:00:00Z"),
          line("warn: 50% of the pool used", "2026-11-23T12:00:01Z"),
          line("GET /b 200", "2026-11-23T12:00:02Z"),
          line("ERROR db down", "2026-11-23T12:00:03Z", "stderr"),
          line("GET /c 500", "2026-11-23T12:00:04Z"),
        ],
      },
    ]);
    const first = await listAppLogs(db, member.workspace.id, {
      appId: app.id,
      limit: 2,
    });
    expect(first.lines.map((entry) => entry.text)).toEqual([
      "GET /c 500",
      "ERROR db down",
    ]);
    expect(first.headId).toBe(first.lines[0]?.id);
    const second = await listAppLogs(db, member.workspace.id, {
      appId: app.id,
      limit: 2,
      cursor: first.nextCursor,
    });
    expect(second.lines.map((entry) => entry.text)).toEqual([
      "GET /b 200",
      "warn: 50% of the pool used",
    ]);

    const texts = async (filters: {
      q?: string;
      level?: "warn" | "error";
      stream?: "stderr";
    }) =>
      (
        await listAppLogs(db, member.workspace.id, {
          appId: app.id,
          ...filters,
        })
      ).lines.map((entry) => entry.text);
    expect(await texts({ q: "50%" })).toEqual(["warn: 50% of the pool used"]);
    // _ is the text, not a wildcard. No line holds an underscore.
    expect(await texts({ q: "_" })).toEqual([]);
    expect(await texts({ level: "warn" })).toEqual([
      "ERROR db down",
      "warn: 50% of the pool used",
    ]);
    expect(await texts({ level: "error" })).toEqual(["ERROR db down"]);
    expect(await texts({ stream: "stderr" })).toEqual(["ERROR db down"]);
  });

  it("hides another workspace's app", async () => {
    const { db } = t.get();
    const { listAppLogs, exportAppLogs } = get();
    const { app } = await createApp("secret");
    const stranger = await t.createMember();
    await expect(
      listAppLogs(db, stranger.workspace.id, { appId: app.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      exportAppLogs(db, stranger.workspace.id, { appId: app.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("tails new lines after the page, with the same filters", async () => {
    const { db } = t.get();
    const { watchAppLogs, listAppLogs } = get();
    const { member, server, app } = await createApp("tail");
    await post(server, [
      {
        appSlug: "tail",
        deploymentId: null,
        lines: [line("old", "2026-11-23T12:00:00Z")],
      },
    ]);
    const { headId } = await listAppLogs(db, member.workspace.id, {
      appId: app.id,
    });
    await post(server, [
      {
        appSlug: "tail",
        deploymentId: null,
        lines: [
          line("info: new", "2026-11-23T12:00:01Z"),
          line("error: new", "2026-11-23T12:00:02Z"),
        ],
      },
    ]);
    const seen: string[] = [];
    for await (const event of watchAppLogs(db, {
      workspaceId: member.workspace.id,
      appId: app.id,
      after: headId,
      level: "error",
      maxWatchMs: 0,
    })) {
      seen.push(...event.lines.map((entry) => entry.text));
    }
    expect(seen).toEqual(["error: new"]);
  });

  it("exports oldest first and clears with an audit event", async () => {
    const { db, AuditEvent, drizzle } = t.get();
    const { exportAppLogs, clearAppLogs, countAppLogs } = get();
    const { member, server, app } = await createApp("export");
    await post(server, [
      {
        appSlug: "export",
        deploymentId: null,
        lines: [
          line("one", "2026-11-23T12:00:00Z"),
          line("ERROR two", "2026-11-23T12:00:01Z", "stderr"),
        ],
      },
    ]);
    const exported = await exportAppLogs(db, member.workspace.id, {
      appId: app.id,
    });
    expect(exported.fileName).toBe("export-logs.txt");
    expect(exported.text).toBe(
      "2026-11-23T12:00:00.000Z stdout - one\n2026-11-23T12:00:01.000Z stderr error ERROR two\n",
    );
    const cleared = await clearAppLogs(db, {
      workspaceId: member.workspace.id,
      appId: app.id,
      actor: { type: "user", id: member.user.id, label: null },
    });
    expect(cleared).toEqual({ deleted: 2 });
    expect(await countAppLogs(db, app.id)).toBe(0);
    const events = await db
      .select()
      .from(AuditEvent)
      .where(drizzle.eq(AuditEvent.workspaceId, member.workspace.id));
    expect(events.map((event) => event.type)).toContain("app.logs_cleared");
  });

  it("prunes old lines and keeps the newest lines per app", async () => {
    const { db } = t.get();
    const { pruneAppLogs, listAppLogs, countAppLogs } = get();
    const { member, server, app } = await createApp("prune");
    await post(server, [
      {
        appSlug: "prune",
        deploymentId: null,
        lines: [
          line("ancient", "2026-11-01T12:00:00Z"),
          ...["a", "b", "c", "d"].map((text, index) =>
            line(text, `2026-11-23T12:00:0${index}Z`),
          ),
        ],
      },
    ]);
    await pruneAppLogs(db, new Date("2026-11-23T13:00:00Z"), {
      days: 7,
      linesPerApp: 3,
      bytesPerApp: 1_000,
    });
    expect(await countAppLogs(db, app.id)).toBe(3);
    const page = await listAppLogs(db, member.workspace.id, { appId: app.id });
    expect(page.lines.map((entry) => entry.text)).toEqual(["d", "c", "b"]);
  });

  it("drops the oldest lines of an app above its byte cap", async () => {
    const { db } = t.get();
    const { pruneAppLogs, listAppLogs } = get();
    const { member, server, app } = await createApp("bytes");
    await post(server, [
      {
        appSlug: "bytes",
        deploymentId: null,
        lines: ["a", "b", "c", "d"].map((text, index) =>
          line(text.repeat(400), `2026-11-23T12:00:0${index}Z`),
        ),
      },
    ]);
    await pruneAppLogs(db, new Date("2026-11-23T13:00:00Z"), {
      days: 7,
      linesPerApp: 100,
      bytesPerApp: 1_000,
    });
    const page = await listAppLogs(db, member.workspace.id, { appId: app.id });
    expect(page.lines.map((entry) => entry.text[0])).toEqual(["d", "c"]);
  });
});
