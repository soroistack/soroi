import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { sendDueAlerts } from "~/features/alerts/server/send-alerts";
import { toNormalizedEvent } from "~/features/events/protocol";
import { ingestEvent } from "~/features/events/server/ingest";
import { createProject } from "~/features/projects/server/create-project";
import { db } from "~/platform/db";
import { pool, statusDb } from "~/platform/postgres";
import { issue } from "~/platform/schema";

const workspaceId = randomUUID();
const userId = randomUUID();
const email = `${userId}@soroi.test`;
const start = Date.now();
const minutes = (count: number) => new Date(start + count * 60_000);
let sent: { to: string; subject: string }[] = [];
let broken = false;

const round = async (now: Date) => {
  sent = [];
  await sendDueAlerts(
    db,
    statusDb,
    async (to, message) => {
      if (broken) throw new Error("mail is down");
      sent.push({ to, subject: message.subject });
    },
    now,
  );
  return sent;
};

const newProject = () =>
  createProject(db, { workspaceId, name: "Shop", platform: "javascript" }).id;

const report = (
  projectId: string,
  type: string,
  page?: { message: string; url: string },
) =>
  ingestEvent(
    db,
    projectId,
    toNormalizedEvent(
      {
        id: randomUUID().replaceAll("-", ""),
        platform: page ? "javascript" : "node",
        level: "error",
        tags: {},
        breadcrumbs: [],
        exception: { type, message: page?.message ?? "broke", frames: [] },
        request: page && { method: "GET", url: page.url },
      },
      new Date(),
      null,
    ),
  ).issueId;

beforeAll(async () => {
  await statusDb.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Alerts test')`,
  );
  await statusDb.execute(
    sql`insert into auth.users (id, email, name) values (${userId}, ${email}, 'Tester')`,
  );
  await statusDb.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'owner')`,
  );
});

afterAll(async () => {
  await statusDb.execute(
    sql`delete from auth.workspaces where id = ${workspaceId}`,
  );
  await statusDb.execute(sql`delete from auth.users where id = ${userId}`);
  await pool.end();
});

it("e-mails a new error once, groups the next ones, and tells when one comes back", async () => {
  const projectId = newProject();
  const first = report(projectId, "TypeError");
  expect(await round(minutes(0))).toEqual([
    { to: email, subject: "Shop: something went wrong on the server" },
  ]);
  report(projectId, "TypeError");
  expect(await round(minutes(20))).toEqual([]);

  report(projectId, "RangeError");
  await round(minutes(21));
  report(projectId, "SyntaxError");
  db.update(issue).set({ status: "resolved" }).where(eq(issue.id, first)).run();
  report(projectId, "TypeError");
  expect(await round(minutes(30))).toEqual([]);
  expect(await round(minutes(40))).toEqual([
    { to: email, subject: "Shop: 2 new errors" },
  ]);
});

it("says in plain words what broke and on which page", async () => {
  const projectId = newProject();
  const url = "https://shop.test/en/cart?code=1";
  report(projectId, "TypeError", {
    message: "Failed to fetch dynamically imported module: /assets/a.js",
    url,
  });
  expect(await round(minutes(0))).toEqual([
    { to: email, subject: "Shop: part of a page did not load (/en/cart)" },
  ]);
  const id = report(projectId, "Error", { message: "x is undefined", url });
  db.update(issue).set({ status: "regressed" }).where(eq(issue.id, id)).run();
  expect(await round(minutes(20))).toEqual([
    {
      to: email,
      subject:
        "Shop: an old error is back, something broke on a page (/en/cart)",
    },
  ]);
});

it("tries again later when the mail is down, and skips an ignored error", async () => {
  const projectId = newProject();
  const id = report(projectId, "TypeError");
  broken = true;
  await round(minutes(0));
  broken = false;
  expect(await round(minutes(1))).toEqual([]);
  expect(await round(minutes(16))).toHaveLength(1);

  const ignored = report(projectId, "RangeError");
  expect(ignored).not.toBe(id);
  db.update(issue)
    .set({ status: "ignored" })
    .where(eq(issue.id, ignored))
    .run();
  expect(await round(minutes(40))).toEqual([]);
});
