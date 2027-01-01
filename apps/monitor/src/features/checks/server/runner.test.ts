import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkNow, runDueChecks } from "~/features/checks/server/runner";
import {
  createIncident,
  getIncident,
  listIncidents,
  postUpdate,
} from "~/features/incidents/server/service";
import { monitor, monitorDay } from "~/features/monitors/server/schema";
import { createMonitor, getMonitor } from "~/features/monitors/server/service";
import { createPage, setPageMonitors } from "~/features/pages/server/service";
import { badgeSummary, publicPage } from "~/features/public/server/service";
import { pool, statusDb } from "~/platform/postgres";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const userId = randomUUID();
const actor: Actor = { userId, workspaceId };
let answer = { status: 200, body: "all good", delay: 0 };
const server = createServer((_, res) => {
  setTimeout(() => {
    res.statusCode = answer.status;
    res.end(answer.body);
  }, answer.delay);
});
let base = "";

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const id of [workspaceId, otherWorkspace]) {
    await statusDb.execute(
      sql`insert into auth.workspaces (id, name) values (${id}, 'Status test')`,
    );
  }
  await statusDb.execute(
    sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Tester')`,
  );
  await statusDb.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'owner')`,
  );
});

afterAll(async () => {
  await statusDb.execute(
    sql`delete from status.page where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await statusDb.execute(
    sql`delete from status.incident where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await statusDb.execute(
    sql`delete from status.monitor where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await statusDb.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await statusDb.execute(sql`delete from auth.users where id = ${userId}`);
  await pool.end();
  server.close();
});

const newMonitor = (values: { keyword?: string; slowMs?: number } = {}) =>
  createMonitor(statusDb, actor, {
    name: `Test ${randomUUID().slice(0, 6)}`,
    url: `${base}/health`,
    keyword: values.keyword ?? null,
    slowMs: values.slowMs ?? 2000,
  });

const fresh = async (id: string) =>
  (await statusDb.select().from(monitor).where(eq(monitor.id, id)))[0]!;

describe("checks", () => {
  it("goes down only after two failed checks and recovers on one good check", async () => {
    const row = await newMonitor();
    answer = { status: 503, body: "", delay: 0 };
    await checkNow(statusDb, row);
    expect((await fresh(row.id)).state).toBe("unknown");
    await checkNow(statusDb, await fresh(row.id));
    const down = await fresh(row.id);
    expect(down.state).toBe("down");
    expect(down.lastError).toBe("The server answered 503.");
    answer = { status: 200, body: "all good", delay: 0 };
    await checkNow(statusDb, down);
    expect((await fresh(row.id)).state).toBe("operational");
    const [day] = await statusDb
      .select()
      .from(monitorDay)
      .where(eq(monitorDay.monitorId, row.id));
    expect(day).toMatchObject({ checks: 3, down: 1, responses: 1 });
  });

  it("fails when the keyword is missing and is degraded when slow", async () => {
    const withKeyword = await newMonitor({ keyword: "healthy" });
    answer = { status: 200, body: "all good", delay: 0 };
    await checkNow(statusDb, withKeyword);
    expect((await fresh(withKeyword.id)).lastError).toBe(
      'The page does not contain "healthy".',
    );
    const slow = await newMonitor({ slowMs: 100 });
    answer = { status: 200, body: "ok", delay: 150 };
    await checkNow(statusDb, slow);
    expect((await fresh(slow.id)).state).toBe("degraded");
    answer = { status: 200, body: "all good", delay: 0 };
  });

  it("counts checks during maintenance apart from downtime", async () => {
    const row = await newMonitor();
    await createIncident(statusDb, actor, {
      kind: "maintenance",
      title: "Upgrade",
      body: "Upgrading.",
      monitorIds: [row.id],
      startsAt: new Date(Date.now() - 60_000),
      endsAt: new Date(Date.now() + 60 * 60_000),
    });
    answer = { status: 500, body: "", delay: 0 };
    await checkNow(statusDb, row);
    await checkNow(statusDb, await fresh(row.id));
    const item = await getMonitor(statusDb, actor, row.id);
    expect(item.state).toBe("maintenance");
    expect(item.uptimes.day).toBeNull();
    answer = { status: 200, body: "all good", delay: 0 };
  });

  it("keeps one incident and one update when a save is sent again", async () => {
    const id = randomUUID();
    const input = {
      id,
      kind: "incident" as const,
      title: "Slow checkout",
      impact: "degraded" as const,
      body: "Looking into it.",
      monitorIds: [(await newMonitor()).id],
    };
    await createIncident(statusDb, actor, input);
    await createIncident(statusDb, actor, { ...input, title: "Slow orders" });
    const update = {
      updateId: randomUUID(),
      status: "resolved",
      body: "Works again.",
    };
    await postUpdate(statusDb, actor, id, update);
    await postUpdate(statusDb, actor, id, update);
    const saved = await getIncident(statusDb, actor, id);
    expect(saved.title).toBe("Slow orders");
    expect(saved.updates.map((row) => row.body)).toEqual([
      "Works again.",
      "Looking into it.",
    ]);
    const all = await listIncidents(statusDb, actor, { limit: 200 });
    expect(all.filter((row) => row.title.startsWith("Slow"))).toHaveLength(1);
  });

  it("claims due monitors once", async () => {
    const row = await newMonitor();
    await statusDb
      .update(monitor)
      .set({ nextCheckAt: new Date(Date.now() - 1000) })
      .where(eq(monitor.id, row.id));
    const [first, second] = await Promise.all([
      runDueChecks(statusDb),
      runDueChecks(statusDb),
    ]);
    expect(first + second).toBeGreaterThanOrEqual(1);
    expect((await fresh(row.id)).nextCheckAt.getTime()).toBeGreaterThan(
      Date.now(),
    );
  });
});

describe("public pages", () => {
  it("shows only its monitors and their incidents, and hides drafts from strangers", async () => {
    const shown = await newMonitor();
    const hidden = await newMonitor();
    const slug = `t-${randomUUID().slice(0, 8)}`;
    const row = await createPage(statusDb, actor, { title: "Test", slug });
    await setPageMonitors(statusDb, actor, row.id, [
      { monitorId: shown.id, label: "Public name" },
    ]);
    await createIncident(statusDb, actor, {
      kind: "incident",
      title: "Hidden one",
      impact: "down",
      body: "Only the hidden monitor.",
      monitorIds: [hidden.id],
    });
    await createIncident(statusDb, actor, {
      kind: "incident",
      title: "Shown one",
      impact: "degraded",
      body: "On the page.",
      monitorIds: [shown.id],
    });

    await expect(publicPage(statusDb, slug, null)).rejects.toThrow(
      "No such status page.",
    );
    const preview = await publicPage(statusDb, slug, userId);
    expect(preview.preview).toBe(true);
    expect(preview.monitors.map((item) => [item.label, item.state])).toEqual([
      ["Public name", "degraded"],
    ]);
    expect(preview.open.map((item) => item.title)).toEqual(["Shown one"]);
    expect(JSON.stringify(preview)).not.toContain(base);
    expect(await badgeSummary(statusDb, slug)).toBeNull();
  });

  it("refuses a taken address and monitors of another workspace", async () => {
    const slug = `t-${randomUUID().slice(0, 8)}`;
    await createPage(statusDb, actor, { title: "One", slug });
    await expect(
      createPage(
        statusDb,
        { userId, workspaceId: otherWorkspace },
        { title: "Two", slug },
      ),
    ).rejects.toThrow("Another status page has this address.");
    const theirs = await createMonitor(
      statusDb,
      { userId, workspaceId: otherWorkspace },
      { name: "Theirs", url: base },
    );
    const own = await createPage(statusDb, actor, {
      title: "Three",
      slug: `${slug}-3`,
    });
    await expect(
      setPageMonitors(statusDb, actor, own.id, [
        { monitorId: theirs.id, label: null },
      ]),
    ).rejects.toThrow("A monitor is not in this workspace.");
  });
});
