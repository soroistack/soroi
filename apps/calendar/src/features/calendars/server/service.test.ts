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
  updateCalendar,
  visibleCalendars,
} from "~/features/calendars/server/service";
import { ageOn } from "~/features/events/kind";
import {
  createEvent,
  listOccurrences,
  listSeries,
  updateEvent,
} from "~/features/events/server/service";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { setNotesPlan } from "~/features/tasks/server/notes-tasks";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const owner = { userId: randomUUID(), workspaceId };
const friend = { userId: randomUUID(), workspaceId };
const stranger = { userId: randomUUID(), workspaceId };
const week = {
  start: "2026-11-30",
  end: "2026-12-07",
  timeZone: "Europe/Tallinn",
};

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test'), (${otherWorkspace}, 'Other')`,
  );
  for (const [actor, name] of [
    [owner, "Owner"],
    [friend, "Friend"],
    [stranger, "Stranger"],
  ] as const) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${name.toLowerCase()}-${actor.userId}@soroi.test`}, ${name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${actor.userId}, 'member')`,
    );
  }
  // The test database has no Notes app. A copy of its page table is enough for the tasks query.
  await db.execute(sql`create schema if not exists notes`);
  await db.execute(
    sql`create table if not exists notes.page (id uuid primary key, workspace_id uuid not null, title text not null default '', plan jsonb)`,
  );
  await db.execute(
    sql`alter table notes.page add column if not exists updated_at timestamptz not null default now(), add column if not exists updated_by uuid`,
  );
});

afterAll(async () => {
  await db.execute(
    sql`delete from calendar.calendar where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from notes.page where workspace_id = ${workspaceId}`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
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

  it("lets a person share with one member, and the workspace level adds to it", async () => {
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

    await updateCalendar(db, owner, id, { workspaceAccess: "edit" });
    expect((await requireCalendar(db, friend, id, "edit")).role).toBe("edit");
    expect((await requireCalendar(db, stranger, id, "view")).role).toBe("edit");
    // Only the owner changes the calendar itself.
    await expect(
      updateCalendar(db, friend, id, { name: "Mine now" }),
    ).rejects.toThrow("Only the owner");
  });

  it("refuses shares with people outside the workspace", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Outside",
      color: "rose",
    });
    await expect(setShare(db, owner, id, randomUUID(), "view")).rejects.toThrow(
      "not in this workspace",
    );
  });
});

describe("events", () => {
  it("shows a shared calendar's events only after the person adds it to their list", async () => {
    const { id } = await createCalendar(db, owner, {
      name: "Team",
      color: "amber",
    });
    await updateCalendar(db, owner, id, { workspaceAccess: "view" });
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
    workspaceId: actor.workspaceId,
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

  it("does not change pages of another workspace", async () => {
    const pageId = randomUUID();
    await db.execute(
      sql`insert into notes.page (id, workspace_id, title) values (${pageId}, ${otherWorkspace}, 'Not yours')`,
    );
    await expect(
      setNotesPlan(db, owner, pageId, { when: null, done: false }),
    ).rejects.toThrow("Page not found");
    await db.execute(sql`delete from notes.page where id = ${pageId}`);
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
