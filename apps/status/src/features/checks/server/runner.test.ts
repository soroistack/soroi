import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkNow, runDueChecks } from "~/features/checks/server/runner";
import { createIncident } from "~/features/incidents/server/service";
import { monitor, monitorDay } from "~/features/monitors/server/schema";
import { createMonitor, getMonitor } from "~/features/monitors/server/service";
import { createPage, setPageMonitors } from "~/features/pages/server/service";
import { badgeSummary, publicPage } from "~/features/public/server/service";
import { db, pool } from "~/platform/db";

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
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${id}, 'Status test')`,
    );
  }
  await db.execute(
    sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Tester')`,
  );
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'owner')`,
  );
});

afterAll(async () => {
  await db.execute(
    sql`delete from status.page where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from status.incident where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from status.monitor where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(sql`delete from auth.users where id = ${userId}`);
  await pool.end();
  server.close();
});

const newMonitor = (values: { keyword?: string; slowMs?: number } = {}) =>
  createMonitor(db, actor, {
    name: `Test ${randomUUID().slice(0, 6)}`,
    url: `${base}/health`,
    keyword: values.keyword ?? null,
    slowMs: values.slowMs ?? 2000,
  });

const fresh = async (id: string) =>
  (await db.select().from(monitor).where(eq(monitor.id, id)))[0]!;

describe("checks", () => {
  it("goes down only after two failed checks and recovers on one good check", async () => {
    const row = await newMonitor();
    answer = { status: 503, body: "", delay: 0 };
    await checkNow(db, row);
    expect((await fresh(row.id)).state).toBe("unknown");
    await checkNow(db, await fresh(row.id));
    const down = await fresh(row.id);
    expect(down.state).toBe("down");
    expect(down.lastError).toBe("The server answered 503.");
    answer = { status: 200, body: "all good", delay: 0 };
    await checkNow(db, down);
    expect((await fresh(row.id)).state).toBe("operational");
    const [day] = await db
      .select()
      .from(monitorDay)
      .where(eq(monitorDay.monitorId, row.id));
    expect(day).toMatchObject({ checks: 3, down: 1, responses: 1 });
  });

  it("fails when the keyword is missing and is degraded when slow", async () => {
    const withKeyword = await newMonitor({ keyword: "healthy" });
    answer = { status: 200, body: "all good", delay: 0 };
    await checkNow(db, withKeyword);
    expect((await fresh(withKeyword.id)).lastError).toBe(
      'The page does not contain "healthy".',
    );
    const slow = await newMonitor({ slowMs: 100 });
    answer = { status: 200, body: "ok", delay: 150 };
    await checkNow(db, slow);
    expect((await fresh(slow.id)).state).toBe("degraded");
    answer = { status: 200, body: "all good", delay: 0 };
  });

  it("counts checks during maintenance apart from downtime", async () => {
    const row = await newMonitor();
    await createIncident(db, actor, {
      kind: "maintenance",
      title: "Upgrade",
      body: "Upgrading.",
      monitorIds: [row.id],
      startsAt: new Date(Date.now() - 60_000),
      endsAt: new Date(Date.now() + 60 * 60_000),
    });
    answer = { status: 500, body: "", delay: 0 };
    await checkNow(db, row);
    await checkNow(db, await fresh(row.id));
    const item = await getMonitor(db, actor, row.id);
    expect(item.state).toBe("maintenance");
    expect(item.uptimes.day).toBeNull();
    answer = { status: 200, body: "all good", delay: 0 };
  });

  it("claims due monitors once", async () => {
    const row = await newMonitor();
    await db
      .update(monitor)
      .set({ nextCheckAt: new Date(Date.now() - 1000) })
      .where(eq(monitor.id, row.id));
    const [first, second] = await Promise.all([
      runDueChecks(db),
      runDueChecks(db),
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
    const row = await createPage(db, actor, { title: "Test", slug });
    await setPageMonitors(db, actor, row.id, [
      { monitorId: shown.id, label: "Public name" },
    ]);
    await createIncident(db, actor, {
      kind: "incident",
      title: "Hidden one",
      impact: "down",
      body: "Only the hidden monitor.",
      monitorIds: [hidden.id],
    });
    await createIncident(db, actor, {
      kind: "incident",
      title: "Shown one",
      impact: "degraded",
      body: "On the page.",
      monitorIds: [shown.id],
    });

    await expect(publicPage(db, slug, null)).rejects.toThrow(
      "No such status page.",
    );
    const preview = await publicPage(db, slug, userId);
    expect(preview.preview).toBe(true);
    expect(preview.monitors.map((item) => [item.label, item.state])).toEqual([
      ["Public name", "degraded"],
    ]);
    expect(preview.open.map((item) => item.title)).toEqual(["Shown one"]);
    expect(JSON.stringify(preview)).not.toContain(base);
    expect(await badgeSummary(db, slug)).toBeNull();
  });

  it("refuses a taken address and monitors of another workspace", async () => {
    const slug = `t-${randomUUID().slice(0, 8)}`;
    await createPage(db, actor, { title: "One", slug });
    await expect(
      createPage(
        db,
        { userId, workspaceId: otherWorkspace },
        { title: "Two", slug },
      ),
    ).rejects.toThrow("Another status page has this address.");
    const theirs = await createMonitor(
      db,
      { userId, workspaceId: otherWorkspace },
      { name: "Theirs", url: base },
    );
    const own = await createPage(db, actor, {
      title: "Three",
      slug: `${slug}-3`,
    });
    await expect(
      setPageMonitors(db, actor, own.id, [
        { monitorId: theirs.id, label: null },
      ]),
    ).rejects.toThrow("A monitor is not in this workspace.");
  });
});
