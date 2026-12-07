import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  deleteCalendar,
  listCalendars,
  visibleCalendars,
} from "~/features/calendars/server/service";
import { createEvent, listOccurrences } from "~/features/events/server/service";
import { feedError } from "~/features/feeds/server/fetch";
import {
  refreshFeed,
  refreshFeedNow,
  subscribeFeed,
} from "~/features/feeds/server/service";
import { db, pool } from "~/platform/db";

// The tests never go to the network: the download returns what `served` holds.
const served = vi.hoisted(() => ({ text: "", error: "" }));
vi.mock("~/features/feeds/server/fetch", async (original) => {
  const real = await original<typeof import("~/features/feeds/server/fetch")>();
  return {
    ...real,
    downloadFeed: async () => {
      if (served.error) throw real.feedError(served.error);
      return served.text;
    },
  };
});

const workspaceId = randomUUID();
const owner = { userId: randomUUID(), workspaceId };
const friend = { userId: randomUUID(), workspaceId };

function ics(title: string, day: string) {
  return `BEGIN:VCALENDAR
X-WR-CALNAME:Trenn
BEGIN:VEVENT
UID:${title}
DTSTART:${day}T080000Z
DTEND:${day}T090000Z
SUMMARY:${title}
END:VEVENT
END:VCALENDAR`;
}

const week = { start: "2026-12-07", end: "2026-12-14", timeZone: "UTC" };

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Feeds')`,
  );
  for (const [actor, name] of [
    [owner, "owner"],
    [friend, "friend"],
  ] as const) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${name}-${actor.userId}@soroi.test`}, ${name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${actor.userId}, 'member')`,
    );
  }
  await db.execute(sql`create schema if not exists notes`);
  await db.execute(
    sql`create table if not exists notes.page (id uuid primary key, workspace_id uuid not null, title text not null default '', plan jsonb)`,
  );
});

afterAll(async () => {
  await db.execute(
    sql`delete from calendar.calendar where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await pool.end();
});

describe("calendars from a link", () => {
  it("adds the feed with its name and events, read-only", async () => {
    served.text = ics("Rehvimees helistab", "20261210");
    served.error = "";
    const { id } = await subscribeFeed(db, owner, {
      url: "webcal://example.com/basic.ics",
      color: "sky",
    });
    const row = (await visibleCalendars(db, owner)).find((c) => c.id === id)!;
    expect(row).toMatchObject({
      name: "Trenn",
      role: "owner",
      feed: true,
      feedUrl: "https://example.com/basic.ics",
      feedError: null,
    });
    const shown = await listOccurrences(db, owner, week, [id]);
    expect(shown.map((o) => o.title)).toEqual(["Rehvimees helistab"]);
    await expect(
      createEvent(db, owner, {
        calendarId: id,
        kind: "event",
        birthYearKnown: false,
        title: "Mine",
        startsAt: new Date("2026-12-08T08:00:00Z"),
        endsAt: new Date("2026-12-08T09:00:00Z"),
        allDay: false,
        repeat: "none",
        repeatUntil: null,
        location: "",
        notes: "",
      }),
    ).rejects.toThrow("comes from a link");
    await expect(
      subscribeFeed(db, owner, {
        url: "https://example.com/basic.ics",
        color: "sky",
      }),
    ).rejects.toThrow("already");
  });

  it("replaces the events on refresh and keeps them when the source fails", async () => {
    served.text = ics("First", "20261208");
    served.error = "";
    const { id } = await subscribeFeed(db, owner, {
      url: "https://example.com/refresh.ics",
      name: "Mine",
      color: "rose",
    });
    served.text = ics("Second", "20261209");
    await refreshFeedNow(db, owner, id);
    const titles = async () =>
      (await listOccurrences(db, owner, week, [id])).map((o) => o.title);
    expect(await titles()).toEqual(["Second"]);
    served.error = "The calendar's server answered 500.";
    await refreshFeed(db, id);
    expect(await titles()).toEqual(["Second"]);
    const row = (await visibleCalendars(db, owner)).find((c) => c.id === id)!;
    expect(row.name).toBe("Mine");
    expect(row.feedError).toBe("The calendar's server answered 500.");
    await expect(refreshFeedNow(db, friend, id)).rejects.toThrow("not found");
  });

  it("leaves nothing behind when the first download fails", async () => {
    served.error = "This link does not give an iCal calendar.";
    await expect(
      subscribeFeed(db, owner, {
        url: "https://example.com/bad",
        color: "sky",
      }),
    ).rejects.toThrow("iCal");
    const feeds = (await visibleCalendars(db, owner)).filter((c) => c.feed);
    expect(feeds.map((c) => c.feedUrl)).not.toContain(
      "https://example.com/bad",
    );
    expect(feedError("x").message).toBe("x");
  });

  it("keeps a normal own calendar next to feeds", async () => {
    const list = await listCalendars(db, owner);
    const own = list.calendars.filter((c) => c.role === "owner" && !c.feed);
    expect(own).toHaveLength(1);
    await expect(deleteCalendar(db, owner, own[0]!.id)).rejects.toThrow(
      "only calendar",
    );
    const feed = list.calendars.find((c) => c.feed)!;
    await deleteCalendar(db, owner, feed.id);
  });
});
