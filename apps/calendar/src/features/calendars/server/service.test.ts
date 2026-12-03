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
import {
  createEvent,
  listOccurrences,
  updateEvent,
} from "~/features/events/server/service";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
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
