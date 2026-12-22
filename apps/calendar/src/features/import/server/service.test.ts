import { randomUUID } from "node:crypto";
import type { ImportedEvent } from "~/features/import/import-input";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { share } from "~/features/calendars/server/schema";
import {
  createCalendar,
  listCalendars,
} from "~/features/calendars/server/service";
import { event } from "~/features/events/server/schema";
import { updateEvent } from "~/features/events/server/service";
import { importEvents, knownEvents } from "~/features/import/server/service";
import { db, pool } from "~/platform/db";

const owner = { userId: randomUUID() };
const other = { userId: randomUUID() };
let calendarId = "";
let secondId = "";

const imported = (importId: string, title: string): ImportedEvent => ({
  importId,
  title,
  startsAt: new Date("2026-12-22T08:00:00Z"),
  endsAt: new Date("2026-12-22T09:00:00Z"),
  allDay: false,
  repeat: "none",
  repeatUntil: null,
  repeatEvery: 1,
  repeatWeekdays: [],
  repeatCount: null,
  location: "",
  notes: "",
});

beforeAll(async () => {
  for (const { userId } of [owner, other])
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Import')`,
    );
  await listCalendars(db, owner);
  calendarId = (await createCalendar(db, owner, { name: "Töö", color: "sky" }))
    .id;
  secondId = (await createCalendar(db, owner, { name: "Kodu", color: "sky" }))
    .id;
});

afterAll(async () => {
  await db.execute(
    sql`delete from calendar.calendar where owner_id in (${owner.userId}, ${other.userId})`,
  );
  await db.execute(
    sql`delete from auth.users where id in (${owner.userId}, ${other.userId})`,
  );
  await pool.end();
});

describe("importEvents", () => {
  it("updates on a second import, also in another calendar, and keeps events changed here", async () => {
    await importEvents(db, owner, {
      calendarId,
      events: [imported("a", "Vana"), imported("b", "Koosolek")],
    });
    const [b] = await db.select().from(event).where(eq(event.importId, "b"));
    await updateEvent(db, owner, b!.id, { title: "Minu pealkiri" });

    expect(
      (
        await knownEvents(db, owner, { calendarId, importIds: ["a", "b", "c"] })
      ).sort((x, y) => x.importId.localeCompare(y.importId)),
    ).toEqual([
      { importId: "a", edited: false },
      { importId: "b", edited: true },
    ]);
    const left = await importEvents(db, owner, {
      calendarId: secondId,
      events: [imported("a", "Uus"), imported("b", "Koosolek 2")],
    });
    expect(left).toEqual(["b"]);
    const rows = await db
      .select({ title: event.title, calendarId: event.calendarId })
      .from(event)
      .where(eq(event.createdBy, owner.userId))
      .orderBy(event.importId);
    expect(rows).toEqual([
      { title: "Uus", calendarId },
      { title: "Minu pealkiri", calendarId },
    ]);
  });

  it("leaves the same meeting alone in a calendar somebody shared", async () => {
    await db
      .insert(share)
      .values({ calendarId, userId: other.userId, level: "edit" });
    await importEvents(db, owner, {
      calendarId,
      events: [imported("meeting", "Koosolek")],
    });
    await listCalendars(db, other);
    const mine = await createCalendar(db, other, {
      name: "Minu",
      color: "sky",
    });
    await importEvents(db, other, {
      calendarId: mine.id,
      events: [imported("meeting", "Minu märkmetega")],
    });
    const rows = await db
      .select({ title: event.title, calendarId: event.calendarId })
      .from(event)
      .where(eq(event.importId, "meeting"))
      .orderBy(event.title);
    expect(rows).toEqual([
      { title: "Koosolek", calendarId },
      { title: "Minu märkmetega", calendarId: mine.id },
    ]);
    await db.delete(share).where(eq(share.calendarId, calendarId));
  });

  it("does not reach the calendars of another person", async () => {
    expect(
      await knownEvents(db, other, { calendarId, importIds: ["a"] }),
    ).toEqual([]);
    await expect(
      importEvents(db, other, { calendarId, events: [imported("z", "Z")] }),
    ).rejects.toThrow();
  });
});
