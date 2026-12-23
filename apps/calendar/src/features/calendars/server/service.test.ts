import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createCalendar,
  listCalendars,
  requireCalendar,
  setListed,
  setShare,
  setNotesActive,
  updateCalendar,
  visibleCalendars,
} from "~/features/calendars/server/service";
import { ageOn } from "~/features/events/kind";
import {
  checkNote,
  createEvent,
  getEvent,
  listOccurrences,
  listSeries,
  updateEvent,
} from "~/features/events/server/service";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { eventToTask, taskToEvent } from "~/features/tasks/server/convert";
import {
  allNotesTasks,
  createNotesTask,
  notesTasks,
  overdueNotesTasks,
  setNotesPlan,
} from "~/features/tasks/server/notes-tasks";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();
const secondWorkspace = randomUUID();
const otherWorkspace = randomUUID();
const owner = { userId: randomUUID() };
const friend = { userId: randomUUID() };
const stranger = { userId: randomUUID() };
// Shares no workspace with the owner.
const outsider = { userId: randomUUID() };
const people = [owner, friend, stranger, outsider];
const week = {
  start: "2026-11-30",
  end: "2026-12-07",
  timeZone: "Europe/Tallinn",
};

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test'), (${secondWorkspace}, 'Second'), (${otherWorkspace}, 'Other')`,
  );
  for (const [actor, name, workspace] of [
    [owner, "Owner", workspaceId],
    [friend, "Friend", workspaceId],
    [stranger, "Stranger", workspaceId],
    [outsider, "Outsider", otherWorkspace],
  ] as const) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${name.toLowerCase()}-${actor.userId}@soroi.test`}, ${name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspace}, ${actor.userId}, 'member')`,
    );
  }
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${secondWorkspace}, ${owner.userId}, 'member')`,
  );
  // The test database has no Notes app. A copy of its page table is enough for the tasks query.
  await db.execute(sql`create schema if not exists notes`);
  await db.execute(
    sql`create table if not exists notes.page (id uuid primary key, workspace_id uuid not null, title text not null default '', plan jsonb)`,
  );
  await db.execute(
    sql`alter table notes.page add column if not exists updated_at timestamptz not null default now(), add column if not exists updated_by uuid,
      add column if not exists doc jsonb, add column if not exists created_by uuid, alter column id set default gen_random_uuid()`,
  );
  await db.execute(
    sql`create table if not exists notes.task_setting (user_id uuid primary key, backlog_days integer not null default 30, updated_at timestamptz not null default now())`,
  );
});

afterAll(async () => {
  for (const person of people) {
    await db.execute(
      sql`delete from calendar.calendar where owner_id = ${person.userId}`,
    );
    await db.execute(
      sql`delete from calendar.viewer where user_id = ${person.userId}`,
    );
  }
  await db.execute(
    sql`delete from notes.page where workspace_id in (${workspaceId}, ${secondWorkspace}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${secondWorkspace}, ${otherWorkspace})`,
  );
  await pool.end();
});

describe("calendar access", () => {
  it("gives everyone one own calendar and hides private calendars from others", async () => {
    const list = await listCalendars(db, owner);
    expect(list.calendars.filter((row) => row.role === "owner")).toHaveLength(
      1,
    );
    const own = list.calendars[0]!;
    expect(
      (await visibleCalendars(db, friend)).some((row) => row.id === own.id),
    ).toBe(false);
    await expect(requireCalendar(db, friend, own.id, "view")).rejects.toThrow(
      "Calendar not found.",
    );
  });

  it("shares a calendar with one person only, never with the whole workspace", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Shared",
      color: "sky",
    });
    await setShare(db, owner, id, friend.userId, "view");
    expect((await requireCalendar(db, friend, id, "view")).role).toBe("view");
    await expect(requireCalendar(db, friend, id, "edit")).rejects.toThrow(
      "only see",
    );
    await expect(requireCalendar(db, stranger, id, "view")).rejects.toThrow(
      "not found",
    );

    await setShare(db, owner, id, friend.userId, "edit");
    expect((await requireCalendar(db, friend, id, "edit")).role).toBe("edit");
    // A workspace member without a share still sees nothing.
    await expect(requireCalendar(db, stranger, id, "view")).rejects.toThrow(
      "not found",
    );
    // Only the owner changes the calendar itself.
    await expect(
      updateCalendar(db, friend, id, { name: "Mine now" }),
    ).rejects.toThrow("Only the owner");
  });

  it("refuses shares with people who share no workspace with the owner", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Outside",
      color: "rose",
    });
    await expect(
      setShare(db, owner, id, outsider.userId, "view"),
    ).rejects.toThrow("one of your workspaces");
  });

  it("keeps one list of calendars, whatever the workspace", async () => {
    const list = await listCalendars(db, owner);
    const own = list.calendars.filter(
      (row) => row.role === "owner" && !row.feed,
    );
    // listCalendars made "Personal" once, not once per workspace.
    expect(own.filter((row) => row.name === "Personal")).toHaveLength(1);
    // Settings are per person, so they survive a workspace switch.
    await setNotesActive(db, owner, false);
    expect((await listCalendars(db, owner)).notesActive).toBe(false);
    await setNotesActive(db, owner, true);
  });
});

describe("events", () => {
  it("shows a shared calendar's events only after the person adds it to their list", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Team",
      color: "amber",
    });
    await setShare(db, owner, id, friend.userId, "view");
    await createEvent(db, owner, {
      calendarId: id,
      kind: "event",
      birthYearKnown: false,
      title: "Planning",
      startsAt: new Date("2026-12-02T08:00:00Z"),
      endsAt: new Date("2026-12-02T09:00:00Z"),
      allDay: false,
      repeat: "none",
      repeatUntil: null,
      location: "",
      notes: "",
    });
    const before = await listOccurrences(db, friend, week);
    expect(before.some((row) => row.title === "Planning")).toBe(false);
    await setListed(db, friend, id, { listed: true });
    const after = await listOccurrences(db, friend, week);
    expect(after.some((row) => row.title === "Planning")).toBe(true);
  });

  it("refuses changes from people who can only see the calendar", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Read only",
      color: "teal",
    });
    await setShare(db, owner, id, friend.userId, "view");
    const created = await createEvent(db, owner, {
      calendarId: id,
      kind: "event",
      birthYearKnown: false,
      title: "Fixed",
      startsAt: new Date("2026-12-03T00:00:00Z"),
      endsAt: new Date("2026-12-04T00:00:00Z"),
      allDay: true,
      repeat: "none",
      repeatUntil: null,
      location: "",
      notes: "",
    });
    await expect(
      updateEvent(db, friend, created.id, { title: "Changed" }),
    ).rejects.toThrow("only see");

    await updateEvent(db, owner, created.id, {
      notes: "- [ ] Milk\n- [ ] Eggs",
    });
    const eggs = { line: 1, text: "Eggs", done: true };
    await expect(checkNote(db, friend, created.id, eggs)).rejects.toThrow(
      "only see",
    );
    await setShare(db, owner, id, friend.userId, "edit");
    await Promise.all([
      checkNote(db, friend, created.id, eggs),
      checkNote(db, owner, created.id, { line: 0, text: "Milk", done: true }),
    ]);
    expect((await getEvent(db, owner, created.id)).notes).toBe(
      "- [x] Milk\n- [x] Eggs",
    );
    await expect(
      checkNote(db, owner, created.id, { line: 0, text: "Bread", done: true }),
    ).rejects.toThrow("notes have changed");
  });

  it("keeps a tick that lands while a save without notes is on its way", async () => {
    const [own] = await visibleCalendars(db, owner);
    const created = await createEvent(db, owner, {
      calendarId: own!.id,
      kind: "event",
      birthYearKnown: false,
      title: "Shopping",
      startsAt: new Date("2026-12-03T00:00:00Z"),
      endsAt: new Date("2026-12-04T00:00:00Z"),
      allDay: true,
      repeat: "none",
      repeatUntil: null,
      location: "",
      notes: "- [ ] Milk",
    });
    // The tick holds the row while the save reads the event, so the save has seen the old notes.
    const save = await db.transaction(async (tx) => {
      await checkNote(tx, owner, created.id, {
        line: 0,
        text: "Milk",
        done: true,
      });
      const saving = updateEvent(db, owner, created.id, { title: "Groceries" });
      await new Promise((resolve) => setTimeout(resolve, 200));
      return { saving };
    });
    await save.saving;
    const stored = await getEvent(db, owner, created.id);
    expect(stored.title).toBe("Groceries");
    expect(stored.notes).toBe("- [x] Milk");
  });

  it("refuses an end before the start and whole days that do not start at midnight", async () => {
    const [own] = await visibleCalendars(db, owner);
    const base = {
      calendarId: own!.id,
      kind: "event" as const,
      birthYearKnown: false,
      title: "Bad",
      allDay: false,
      repeat: "none" as const,
      repeatUntil: null,
      location: "",
      notes: "",
    };
    await expect(
      createEvent(db, owner, {
        ...base,
        startsAt: new Date("2026-12-03T10:00:00Z"),
        endsAt: new Date("2026-12-03T09:00:00Z"),
      }),
    ).rejects.toThrow("end after it starts");
    await expect(
      createEvent(db, owner, {
        ...base,
        allDay: true,
        startsAt: new Date("2026-12-03T10:00:00Z"),
        endsAt: new Date("2026-12-04T10:00:00Z"),
      }),
    ).rejects.toThrow("midnight");
  });
});

function claims(access: "read" | "write", actor = owner) {
  return {
    app: "calendar",
    userId: actor.userId,
    // Calendar ignores the workspace of the agent's connection.
    workspaceId: otherWorkspace,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims;
}

async function rpc(
  method: string,
  params: Record<string, unknown>,
  token?: string,
) {
  const response = await handleMcpRequest(
    new Request("http://calendar.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  return response;
}

async function call(name: string, args: Record<string, unknown>) {
  const response = await rpc(
    "tools/call",
    { name, arguments: args },
    signRelayToken(env.AUTH_SECRET, claims("write")),
  );
  const body = (await response.json()) as {
    result: { isError?: boolean; content: { text: string }[] };
  };
  return {
    isError: body.result.isError,
    text: body.result.content[0]?.text ?? "",
  };
}

describe("birthdays and repeating events", () => {
  const birthday = (calendarId: string, day: string) => ({
    calendarId,
    kind: "birthday" as const,
    birthYearKnown: true,
    title: "Mum",
    startsAt: new Date(`${day}T00:00:00Z`),
    endsAt: new Date(new Date(`${day}T00:00:00Z`).getTime() + 86_400_000),
    allDay: true,
    repeat: "yearly" as const,
    repeatUntil: null,
    location: "Somewhere",
    notes: "Ignored",
  });

  it("keeps a birthday to a name and a day, every year", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Family",
      color: "rose",
    });
    const created = await createEvent(db, owner, birthday(id, "1962-12-10"));
    const [row] = (
      await listSeries(
        db,
        owner,
        "Europe/Tallinn",
        new Date("2026-12-03T10:00:00Z"),
      )
    ).filter((item) => item.id === created.id);
    expect(row).toMatchObject({ kind: "birthday", location: "", notes: "" });
    expect(row!.next?.toISOString()).toBe("2026-12-10T00:00:00.000Z");
    await expect(
      createEvent(db, owner, { ...birthday(id, "1962-12-10"), repeat: "none" }),
    ).rejects.toThrow("every year");
  });

  it("shows no age for a birthday without a year, and keeps it in the base year", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Friends",
      color: "amber",
    });
    const created = await createEvent(db, owner, {
      ...birthday(id, "2000-12-11"),
      title: "Kai",
      birthYearKnown: false,
    });
    const [row] = (
      await listSeries(
        db,
        owner,
        "Europe/Tallinn",
        new Date("2026-12-03T10:00:00Z"),
      )
    ).filter((item) => item.id === created.id);
    expect(row).toMatchObject({ birthYearKnown: false });
    expect(row!.next?.toISOString()).toBe("2026-12-11T00:00:00.000Z");
    expect(ageOn(row!.seriesStart, row!.next!, row!.birthYearKnown)).toBeNull();
    await expect(
      createEvent(db, owner, {
        ...birthday(id, "1990-12-11"),
        birthYearKnown: false,
      }),
    ).rejects.toThrow("without a year");
  });

  it("lists ended series last, without a next time", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Old",
      color: "teal",
    });
    await createEvent(db, owner, {
      calendarId: id,
      kind: "event",
      birthYearKnown: false,
      title: "Old course",
      startsAt: new Date("2025-01-06T08:00:00Z"),
      endsAt: new Date("2025-01-06T09:00:00Z"),
      allDay: false,
      repeat: "weekly",
      repeatUntil: "2025-03-01",
      location: "",
      notes: "",
    });
    const series = await listSeries(
      db,
      owner,
      "Europe/Tallinn",
      new Date("2026-12-03T10:00:00Z"),
    );
    expect(series.at(-1)).toMatchObject({ title: "Old course", next: null });
  });
});

describe("custom repeats", () => {
  it("keeps the custom rule when a change leaves it out, as older apps do", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Custom",
      color: "teal",
    });
    const created = await createEvent(db, owner, {
      calendarId: id,
      kind: "event",
      birthYearKnown: false,
      title: "Swimming",
      startsAt: new Date("2026-12-02T16:00:00Z"),
      endsAt: new Date("2026-12-02T17:00:00Z"),
      allDay: false,
      repeat: "weekly",
      repeatUntil: null,
      repeatEvery: 2,
      repeatWeekdays: [3, 1, 3],
      repeatCount: 4,
      location: "",
      notes: "",
    });
    await updateEvent(db, owner, created.id, { title: "Swim" });
    expect(await getEvent(db, owner, created.id)).toMatchObject({
      title: "Swim",
      repeatEvery: 2,
      repeatWeekdays: [1, 3],
      repeatCount: 4,
    });
    const shown = await listOccurrences(db, owner, {
      start: "2026-11-30",
      end: "2027-02-01",
      timeZone: "UTC",
    });
    expect(
      shown
        .filter((row) => row.id === created.id)
        .map((row) => row.start.toISOString().slice(0, 10)),
    ).toEqual(["2026-12-02", "2026-12-14", "2026-12-16", "2026-12-28"]);
  });

  it("refuses an end date together with a number of times", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Both ends",
      color: "teal",
    });
    await expect(
      createEvent(db, owner, {
        calendarId: id,
        kind: "event",
        birthYearKnown: false,
        title: "Course",
        startsAt: new Date("2026-12-02T16:00:00Z"),
        endsAt: new Date("2026-12-02T17:00:00Z"),
        allDay: false,
        repeat: "daily",
        repeatUntil: "2027-01-01",
        repeatCount: 5,
        location: "",
        notes: "",
      }),
    ).rejects.toThrow("not both");
  });
});

describe("Notes tasks", () => {
  it("changes a page's date and task state by the Notes rules and keeps the reminder", async () => {
    const pageId = randomUUID();
    await db.execute(
      sql`insert into notes.page (id, workspace_id, title, plan) values (${pageId}, ${workspaceId}, 'Call the bank',
        ${JSON.stringify({ when: { date: "2026-12-04", time: "09:00", endDate: null, endTime: null, remind: 15 }, done: false })}::jsonb)`,
    );
    // An end time before the start goes, as in Notes.
    await setNotesPlan(db, friend, pageId, {
      when: {
        date: "2026-12-05",
        time: "10:00",
        endDate: "2026-12-05",
        endTime: "09:00",
      },
      done: true,
    });
    const [after] = (
      await db.execute<{ plan: unknown; updated_by: string }>(
        sql`select plan, updated_by from notes.page where id = ${pageId}`,
      )
    ).rows;
    expect(after!.plan).toEqual({
      when: {
        date: "2026-12-05",
        time: "10:00",
        endDate: null,
        endTime: null,
        remind: 15,
      },
      done: true,
    });
    expect(after!.updated_by).toBe(friend.userId);
    await setNotesPlan(db, owner, pageId, { when: null, done: null });
    const [cleared] = (
      await db.execute<{ plan: unknown }>(
        sql`select plan from notes.page where id = ${pageId}`,
      )
    ).rows;
    expect(cleared!.plan).toBeNull();
  });

  it("moves a late task ticked off to the day it was ticked", async () => {
    const pageId = randomUUID();
    await db.execute(
      sql`insert into notes.page (id, workspace_id, title, plan) values (${pageId}, ${workspaceId}, 'Renew passport',
        ${JSON.stringify({ when: { date: "2026-12-01", time: "14:00", endDate: null, endTime: null, remind: 30 }, done: false })}::jsonb)`,
    );
    await setNotesPlan(db, owner, pageId, {
      when: { date: "2026-12-01", time: "14:00", endDate: null, endTime: null },
      done: true,
      today: "2026-12-07",
    });
    const [after] = (
      await db.execute<{ plan: unknown }>(
        sql`select plan from notes.page where id = ${pageId}`,
      )
    ).rows;
    expect(after!.plan).toEqual({
      when: {
        date: "2026-12-07",
        time: "14:00",
        endDate: null,
        endTime: null,
        remind: 30,
      },
      done: true,
    });
    await db.execute(sql`delete from notes.page where id = ${pageId}`);
  });

  it("lists open tasks whose due day has passed, and only those", async () => {
    const plan = (date: string, endDate: string | null, done: boolean | null) =>
      JSON.stringify({
        when: { date, time: null, endDate, endTime: null, remind: null },
        done,
      });
    const late = randomUUID();
    const rows = [
      [late, "Pay invoice", plan("2026-12-01", null, false)],
      [randomUUID(), "Done already", plan("2026-12-01", null, true)],
      [randomUUID(), "Plain dated page", plan("2026-12-01", null, null)],
      [randomUUID(), "Due today", plan("2026-12-07", null, false)],
      [
        randomUUID(),
        "Runs into today",
        plan("2026-12-05", "2026-12-07", false),
      ],
    ] as const;
    for (const [id, title, json] of rows) {
      await db.execute(
        sql`insert into notes.page (id, workspace_id, title, plan) values (${id}, ${workspaceId}, ${title}, ${json}::jsonb)`,
      );
    }
    const overdue = await overdueNotesTasks(
      db,
      owner.userId,
      "2026-12-07",
      "UTC",
    );
    expect(overdue.map((task) => task.pageId)).toEqual([late]);
    // The desktop app gets the late task once, marked, so it shows it on today.
    const all = await allNotesTasks(db, owner.userId, "2026-11-30", {
      today: "2026-12-07",
      timeZone: "UTC",
    });
    expect(all.filter((task) => task.pageId === late)).toEqual([
      expect.objectContaining({ late: true }),
    ]);
    expect(
      await overdueNotesTasks(db, outsider.userId, "2026-12-07", "UTC"),
    ).toEqual([]);
  });

  it("leaves tasks in the Notes backlog off today, by the person's setting", async () => {
    const stale = randomUUID();
    await db.execute(
      sql`insert into notes.page (id, workspace_id, title, plan, updated_at) values (${stale}, ${workspaceId}, 'Learn Finnish',
        ${JSON.stringify({ when: { date: "2026-10-01", time: null, endDate: null, endTime: null, remind: null }, done: false })}::jsonb,
        '2026-10-01T10:00:00Z')`,
    );
    const late = async () =>
      (await overdueNotesTasks(db, owner.userId, "2026-12-07", "UTC")).map(
        (task) => task.pageId,
      );
    // 67 days without activity: past the default 30.
    expect(await late()).not.toContain(stale);
    await db.execute(
      sql`insert into notes.task_setting (user_id, backlog_days) values (${owner.userId}, 90)`,
    );
    expect(await late()).toContain(stale);
    await db.execute(
      sql`update notes.task_setting set backlog_days = 0 where user_id = ${owner.userId}`,
    );
    expect(await late()).toContain(stale);
    await db.execute(
      sql`delete from notes.task_setting where user_id = ${owner.userId}`,
    );
  });

  it("changes pages in every workspace of the person", async () => {
    const pageId = randomUUID();
    await db.execute(
      sql`insert into notes.page (id, workspace_id, title) values (${pageId}, ${secondWorkspace}, 'Second job')`,
    );
    await setNotesPlan(db, owner, pageId, { when: null, done: true });
    await expect(
      setNotesPlan(db, friend, pageId, { when: null, done: false }),
    ).rejects.toThrow("Page not found");
  });

  it("does not change pages of a workspace the person is not in", async () => {
    const pageId = randomUUID();
    await db.execute(
      sql`insert into notes.page (id, workspace_id, title) values (${pageId}, ${otherWorkspace}, 'Not yours')`,
    );
    await expect(
      setNotesPlan(db, owner, pageId, { when: null, done: false }),
    ).rejects.toThrow("Page not found");
    await db.execute(sql`delete from notes.page where id = ${pageId}`);
  });

  it("turns a single event into a task and back, with the same times", async () => {
    const { id: calendarId } = await createCalendar(db, owner, {
      name: "Errands",
      color: "amber",
    });
    const { id: eventId } = await createEvent(db, owner, {
      calendarId,
      kind: "event",
      birthYearKnown: false,
      title: "Tyre change",
      startsAt: new Date("2026-12-10T08:30:00Z"),
      endsAt: new Date("2026-12-10T10:00:00Z"),
      allDay: false,
      repeat: "none",
      repeatUntil: null,
      location: "Aiandi tee 19/1",
      notes: "Winter tyres",
    });
    // The task goes to the person's own workspace.
    await db.execute(
      sql`update auth.members set role = 'owner' where workspace_id = ${secondWorkspace} and user_id = ${owner.userId}`,
    );
    const { pageId } = await eventToTask(db, owner, {
      eventId,
      timeZone: week.timeZone,
    });
    await expect(getEvent(db, owner, eventId)).rejects.toThrow("not found");
    const [page] = (
      await db.execute<{ workspace_id: string; doc: unknown }>(
        sql`select workspace_id, doc from notes.page where id = ${pageId}`,
      )
    ).rows;
    expect(page!.workspace_id).toBe(secondWorkspace);
    expect(JSON.stringify(page!.doc)).toContain("Winter tyres");
    const [task] = await notesTasks(
      db,
      owner.userId,
      "2026-12-10",
      "2026-12-11",
    );
    expect(task).toMatchObject({
      pageId,
      title: "Tyre change",
      done: false,
      when: { date: "2026-12-10", time: "10:30", endTime: "12:00" },
    });
    // A friend in the first workspace cannot see the page in the second one.
    await expect(
      taskToEvent(db, friend, { pageId, calendarId, timeZone: week.timeZone }),
    ).rejects.toThrow("Task not found");
    const { eventId: back } = await taskToEvent(db, owner, {
      pageId,
      calendarId,
      timeZone: week.timeZone,
    });
    expect(await getEvent(db, owner, back)).toMatchObject({
      title: "Tyre change",
      startsAt: new Date("2026-12-10T08:30:00Z"),
      endsAt: new Date("2026-12-10T10:00:00Z"),
      allDay: false,
    });
    expect(
      await notesTasks(db, owner.userId, "2026-12-10", "2026-12-11"),
    ).toEqual([]);
    const [kept] = (
      await db.execute(sql`select id from notes.page where id = ${pageId}`)
    ).rows;
    expect(kept).toBeDefined();
    // A task page with nothing written on it goes when it becomes an event.
    const empty = await createNotesTask(db, owner, {
      workspaceId: secondWorkspace,
      title: "Call the bank",
      when: { date: "2026-12-11", time: null, endDate: null, endTime: null },
    });
    await taskToEvent(db, owner, {
      pageId: empty.pageId,
      calendarId,
      timeZone: week.timeZone,
    });
    const gone = await db.execute(
      sql`select id from notes.page where id = ${empty.pageId}`,
    );
    expect(gone.rows).toEqual([]);
  });
});

describe("MCP", () => {
  it("refuses requests without Account's relay token", async () => {
    const response = await rpc("tools/list", {});
    expect(response.status).toBe(401);
  });

  it("hides write tools from read access", async () => {
    const response = await rpc(
      "tools/list",
      {},
      signRelayToken(env.AUTH_SECRET, claims("read")),
    );
    const body = (await response.json()) as {
      result: { tools: { name: string }[] };
    };
    expect(body.result.tools.map((tool) => tool.name)).toEqual([
      "list_calendars",
      "list_events",
    ]);
  });

  it("creates an event and lists it with the dated Notes pages of the days", async () => {
    await db.execute(
      sql`insert into notes.page (id, workspace_id, title, plan) values (${randomUUID()}, ${workspaceId}, 'Pack the car',
        ${JSON.stringify({ when: { date: "2026-12-05", time: null, endDate: null, endTime: null, remind: null }, done: false })}::jsonb)`,
    );
    await db.execute(
      sql`insert into notes.page (id, workspace_id, title, plan) values (${randomUUID()}, ${secondWorkspace}, 'Pick up the parcel',
        ${JSON.stringify({ when: { date: "2026-12-05", time: null, endDate: null, endTime: null, remind: null }, done: false })}::jsonb)`,
    );
    await db.execute(
      sql`insert into notes.page (id, workspace_id, title, plan) values (${randomUUID()}, ${otherWorkspace}, 'Not your page',
        ${JSON.stringify({ when: { date: "2026-12-05", time: null, endDate: null, endTime: null, remind: null }, done: false })}::jsonb)`,
    );
    const created = await call("create_event", {
      title: "Dinner",
      start: "2026-12-05T18:00:00+02:00",
      end: "2026-12-05T20:00:00+02:00",
    });
    expect(created.isError).toBeFalsy();
    const listed = await call("list_events", {
      from: "2026-12-05",
      to: "2026-12-05",
      timeZone: "Europe/Tallinn",
    });
    expect(listed.text).toContain('"start": "2026-12-05T18:00+02:00"');
    expect(listed.text).toContain("Pack the car");
    expect(listed.text).toContain("Pick up the parcel");
    expect(listed.text).not.toContain("Not your page");
  });

  it("shares a calendar by e-mail", async () => {
    await call("create_calendar", { name: "Family", color: "pink" });
    const [friendRow] = (
      await db.execute<{ email: string }>(
        sql`select email from auth.users where id = ${friend.userId}`,
      )
    ).rows;
    const shared = await call("share_calendar", {
      calendar: "Family",
      with: friendRow!.email,
      access: "edit",
    });
    expect(shared.isError).toBeFalsy();
    const calendars = await visibleCalendars(db, friend);
    expect(calendars.find((row) => row.name === "Family")?.role).toBe("edit");
  });
});
