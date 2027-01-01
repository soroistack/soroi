import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanupList } from "~/features/cleanup/server/service";
import { zonedTime } from "~/features/clock/zone";
import {
  createEntry,
  deleteEntry,
  entryHistory,
  getEntry,
  listEntries,
  runningEntry,
  setChecked,
  startTimer,
  stopTimer,
  updateEntry,
} from "~/features/entries/server/service";
import { createLock, removeLock } from "~/features/locks/server/service";
import {
  createClient,
  createProject,
  listCatalog,
  updateClient,
  updateProject,
} from "~/features/projects/server/service";
import {
  askQuestion,
  getQuestion,
  listQuestions,
  replyToQuestion,
  setQuestionStatus,
  unreadCount,
} from "~/features/questions/server/service";
import { hoursReport } from "~/features/report/server/service";
import { db, pool } from "~/platform/db";

const zone = "Europe/Tallinn";
const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const boss: Actor = {
  userId: randomUUID(),
  workspaceId,
  isAdmin: true,
  timeZone: zone,
};
const mari: Actor = {
  userId: randomUUID(),
  workspaceId,
  isAdmin: false,
  timeZone: zone,
};
const jaan: Actor = {
  userId: randomUUID(),
  workspaceId,
  isAdmin: false,
  timeZone: zone,
};
const stranger: Actor = {
  userId: randomUUID(),
  workspaceId: otherWorkspace,
  isAdmin: true,
  timeZone: zone,
};

const when = (date: string, time: string) => zonedTime(date, time, zone);
let website = "";
let internal = "";
let acme = "";

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test'), (${otherWorkspace}, 'Other')`,
  );
  for (const [actor, role, name] of [
    [boss, "owner", "Boss"],
    [mari, "member", "Mari"],
    [jaan, "member", "Jaan"],
    [stranger, "owner", "Stranger"],
  ] as const) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${actor.userId}@soroi.test`}, ${name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${actor.workspaceId}, ${actor.userId}, ${role})`,
    );
  }
  acme = (await createClient(db, boss, { name: "Acme" })).id;
  website = (await createProject(db, boss, { name: "Website", clientId: acme }))
    .id;
  internal = (await createProject(db, boss, { name: "Internal" })).id;
});

afterAll(async () => {
  for (const table of ["question", "lock", "entry", "entry_change"]) {
    await db.execute(
      sql`delete from ${sql.identifier("time")}.${sql.identifier(table)} where workspace_id in (${workspaceId}, ${otherWorkspace})`,
    );
  }
  await db.execute(
    sql`delete from time.project where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from time.client where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await pool.end();
});

describe("projects", () => {
  it("lets only admins make projects", async () => {
    await expect(createProject(db, mari, { name: "Mine" })).rejects.toThrow(
      /owners and admins/,
    );
    await expect(createProject(db, boss, { name: "website" })).rejects.toThrow(
      /already exists/,
    );
  });
});

describe("timer", () => {
  it("runs one timer per person and stops the old one", async () => {
    const first = await startTimer(db, mari, {
      description: "Header",
      projectId: website,
    });
    const second = await startTimer(db, mari, { description: "Footer" });
    expect((await runningEntry(db, mari))?.id).toBe(second.id);
    expect((await getEntry(db, mari, first.id)).endedAt).not.toBeNull();
    const stopped = await stopTimer(db, mari);
    expect(stopped?.id).toBe(second.id);
    expect(await runningEntry(db, mari)).toBeNull();
    expect(await stopTimer(db, mari)).toBeNull();
  });

  it("refuses an archived project", async () => {
    const old = (await createProject(db, boss, { name: "Old site" })).id;
    await updateProject(db, boss, old, { archived: true });
    await expect(startTimer(db, mari, { projectId: old })).rejects.toThrow(
      /archived/,
    );
  });
});

describe("entries", () => {
  it("keeps hours private to the person and the admins", async () => {
    const own = await createEntry(db, mari, {
      projectId: website,
      description: "Design",
      startedAt: when("2026-11-02", "09:00"),
      endedAt: when("2026-11-02", "12:00"),
    });
    await expect(
      updateEntry(db, jaan, own.id, { description: "Mine now" }),
    ).rejects.toThrow(/not found/);
    await expect(
      listEntries(db, jaan, {
        userId: mari.userId,
        from: when("2026-11-01", "00:00"),
        to: when("2026-12-01", "00:00"),
      }),
    ).rejects.toThrow(/other people/);
    await expect(getEntry(db, stranger, own.id)).rejects.toThrow(/not found/);
    const fixed = await updateEntry(db, boss, own.id, {
      description: "Design review",
    });
    expect(fixed.description).toBe("Design review");
    const history = await entryHistory(db, mari, own.id);
    expect(history.map((change) => [change.kind, change.actorId])).toEqual([
      ["created", mari.userId],
      ["updated", boss.userId],
    ]);
    expect(history[1]?.before?.description).toBe("Design");
  });

  it("keeps one entry when a save is sent again", async () => {
    const input = {
      id: randomUUID(),
      startedAt: when("2026-11-04", "09:00"),
      endedAt: when("2026-11-04", "10:00"),
    };
    await createEntry(db, mari, input);
    await createEntry(db, mari, input);
    const entries = await listEntries(db, mari, {
      from: when("2026-11-04", "00:00"),
      to: when("2026-11-05", "00:00"),
    });
    expect(entries.map((row) => row.id)).toEqual([input.id]);
    await expect(createEntry(db, jaan, input)).rejects.toThrow(/not found/);
  });

  it("refuses an end before the start", async () => {
    await expect(
      createEntry(db, mari, {
        startedAt: when("2026-11-03", "12:00"),
        endedAt: when("2026-11-03", "11:00"),
      }),
    ).rejects.toThrow(/before the start/);
  });
});

describe("locks", () => {
  it("freezes invoiced hours of the client, and only those", async () => {
    const billed = await createEntry(db, mari, {
      projectId: website,
      startedAt: when("2026-10-10", "09:00"),
      endedAt: when("2026-10-10", "10:00"),
    });
    const inside = await createEntry(db, mari, {
      projectId: internal,
      startedAt: when("2026-10-11", "09:00"),
      endedAt: when("2026-10-11", "10:00"),
    });
    const { id: lockId } = await createLock(db, boss, {
      clientId: acme,
      from: "2026-10-01",
      to: "2026-10-31",
    });
    expect((await getEntry(db, mari, billed.id)).locked).toBe(true);
    expect((await getEntry(db, mari, inside.id)).locked).toBe(false);
    await expect(
      updateEntry(db, boss, billed.id, { description: "Later" }),
    ).rejects.toThrow(/locked/);
    await expect(deleteEntry(db, mari, billed.id)).rejects.toThrow(/locked/);
    // Moving an entry into the locked client is a change to the invoice too.
    await expect(
      updateEntry(db, mari, inside.id, { projectId: website }),
    ).rejects.toThrow(/locked/);
    await expect(
      createEntry(db, mari, {
        projectId: website,
        startedAt: when("2026-10-31", "23:00"),
        endedAt: when("2026-10-31", "23:30"),
      }),
    ).rejects.toThrow(/locked/);
    await createEntry(db, mari, {
      projectId: website,
      startedAt: when("2026-11-01", "00:00"),
      endedAt: when("2026-11-01", "00:30"),
    });
    await removeLock(db, boss, lockId);
    await updateEntry(db, boss, billed.id, { description: "Later" });
  });
});

describe("questions", () => {
  it("sends a notice both ways and shows what changed", async () => {
    const entry = await createEntry(db, jaan, {
      projectId: website,
      description: "Meeting",
      startedAt: when("2026-11-20", "08:00"),
      endedAt: when("2026-11-20", "18:00"),
    });
    await expect(
      askQuestion(db, jaan, { entryId: entry.id, body: "Why?" }),
    ).rejects.toThrow(/owners and admins/);
    const { id } = await askQuestion(db, boss, {
      entryId: entry.id,
      body: "Was this meeting really 10 hours?",
    });
    expect(await unreadCount(db, jaan)).toBe(1);
    expect(await unreadCount(db, boss)).toBe(0);
    expect(await listQuestions(db, mari)).toEqual([]);

    const opened = await getQuestion(db, jaan, id);
    expect(opened.entries.map((item) => item.id)).toEqual([entry.id]);
    expect(await unreadCount(db, jaan)).toBe(0);

    await updateEntry(db, jaan, entry.id, {
      endedAt: when("2026-11-20", "09:00"),
    });
    await replyToQuestion(db, jaan, id, "Fixed, it was one hour.");
    expect(await unreadCount(db, boss)).toBe(1);
    const [listed] = await listQuestions(db, boss);
    expect(listed).toMatchObject({
      id,
      unread: true,
      messages: 2,
      firstMessage: "Was this meeting really 10 hours?",
    });
    const thread = await getQuestion(db, boss, id);
    expect(thread.messages).toHaveLength(2);
    expect(thread.changes.map((change) => change.actorId)).toEqual([
      jaan.userId,
    ]);
    await expect(setQuestionStatus(db, jaan, id, "resolved")).rejects.toThrow(
      /owners and admins/,
    );
    await setQuestionStatus(db, boss, id, "resolved");
    expect(await listQuestions(db, jaan)).toEqual([]);
    expect(await listQuestions(db, jaan, { status: "resolved" })).toHaveLength(
      1,
    );
  });

  it("asks about a period and lists its entries", async () => {
    await createEntry(db, jaan, {
      projectId: internal,
      startedAt: when("2026-11-24", "09:00"),
      endedAt: when("2026-11-24", "17:00"),
    });
    const { id } = await askQuestion(db, boss, {
      personId: jaan.userId,
      from: "2026-11-23",
      to: "2026-11-29",
      body: "Only one day this week?",
    });
    const thread = await getQuestion(db, jaan, id);
    expect(thread.question.startDate).toBe("2026-11-23");
    expect(thread.entries).toHaveLength(1);
    // A new entry in the period reaches the admin as a notice.
    await createEntry(db, jaan, {
      projectId: internal,
      startedAt: when("2026-11-25", "09:00"),
      endedAt: when("2026-11-25", "17:00"),
    });
    expect(await unreadCount(db, boss)).toBe(1);
  });
});

describe("admin views", () => {
  it("totals a client's hours per project and person", async () => {
    const report = await hoursReport(db, boss, {
      client: acme,
      from: "2026-11-01",
      to: "2026-11-30",
    });
    const hours = Object.fromEntries(
      report.projects.map((item) => [item.name, item.ms / 3600_000]),
    );
    expect(hours).toEqual({ Website: 3 + 0.5 + 1 });
    expect(report.people.map((person) => person.name)).toEqual([
      "Jaan",
      "Mari",
    ]);
    await expect(
      hoursReport(db, mari, {
        client: acme,
        from: "2026-11-01",
        to: "2026-11-30",
      }),
    ).rejects.toThrow(/owners and admins/);
  });

  it("prices a client's hours and hides the rate from members", async () => {
    await updateClient(db, boss, acme, { hourlyRate: 8000 });
    const report = await hoursReport(db, boss, {
      client: "all",
      from: "2026-11-01",
      to: "2026-11-30",
    });
    const site = report.projects.find((item) => item.name === "Website");
    expect(site?.amount).toBe(4.5 * 8000);
    expect(report.totals).toEqual([{ currency: "EUR", amount: 4.5 * 8000 }]);
    await updateClient(db, boss, acme, { currency: "GBP" });
    const pounds = await hoursReport(db, boss, {
      client: acme,
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(pounds.totals).toEqual([{ currency: "GBP", amount: 4.5 * 8000 }]);
    const own = (await listCatalog(db, boss)).clients.find(
      (item) => item.id === acme,
    );
    const seen = (await listCatalog(db, mari)).clients.find(
      (item) => item.id === acme,
    );
    expect(own?.hourlyRate).toBe(8000);
    expect(seen?.hourlyRate).toBeNull();
    await expect(
      updateClient(db, mari, acme, { hourlyRate: 1 }),
    ).rejects.toThrow(/owners and admins/i);
    await updateClient(db, boss, acme, { hourlyRate: null, currency: "EUR" });
  });

  it("lists entries that look wrong until an admin checks them", async () => {
    const loose = await createEntry(db, mari, {
      startedAt: when("2026-11-05", "09:00"),
      endedAt: when("2026-11-05", "10:00"),
    });
    const list = await cleanupList(db, boss, {
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(list.find((item) => item.id === loose.id)?.kinds).toEqual([
      "noProject",
    ]);
    await setChecked(db, boss, loose.id, true);
    const after = await cleanupList(db, boss, {
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(after.some((item) => item.id === loose.id)).toBe(false);
  });
});
