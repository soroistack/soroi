import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createCalendar, setShare } from "~/features/calendars/server/service";
import { db, pool } from "~/platform/db";
import { appRouter } from "~/platform/root-router";

const session = vi.hoisted(() => ({ user: { id: "" } }));
vi.mock("~/platform/auth", () => ({
  auth: { user: () => Promise.resolve(session.user) },
}));

const workspaceId = randomUUID();
const owner = { userId: randomUUID() };
const friend = { userId: randomUUID() };
const api = appRouter.createCaller({ db, headers: new Headers() });

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test')`,
  );
  for (const { userId } of [owner, friend]) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Person')`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'member')`,
    );
  }
  session.user.id = owner.userId;
});

afterAll(async () => {
  await db.execute(
    sql`delete from calendar.calendar where owner_id = ${owner.userId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await pool.end();
});

// The web app and the phone app both save through this API.
describe("saving a new event", () => {
  const since = new Date("2026-12-01T00:00:00Z");
  const fieldsFor = (calendarId: string) => ({
    calendarId,
    title: "Dentist",
    startsAt: new Date("2026-12-02T08:00:00Z"),
    endsAt: new Date("2026-12-02T09:00:00Z"),
    allDay: false,
    repeat: "weekly" as const,
    repeatUntil: null,
    location: "",
    notes: "",
  });
  const eventsIn = async (calendarId: string) =>
    (await api.events.all({ since })).filter(
      (row) => row.calendarId === calendarId,
    );

  it("makes one event when the answer got lost and the person saves again", async () => {
    const home = await createCalendar(db, owner, {
      name: "Home",
      color: "sky",
    });
    const fields = { ...fieldsFor(home.id), id: randomUUID() };
    await Promise.all([api.events.create(fields), api.events.create(fields)]);
    const again = await api.events.create({ ...fields, title: "Dentist, 2nd" });
    expect(await eventsIn(home.id)).toMatchObject([
      { id: fields.id, title: "Dentist, 2nd", repeat: "weekly" },
    ]);
    expect(again).toEqual({ id: fields.id });

    // Someone who only sees the calendar cannot change its event through the id.
    await setShare(db, owner, home.id, friend.userId, "view");
    session.user.id = friend.userId;
    const own = await createCalendar(db, friend, {
      name: "Own",
      color: "rose",
    });
    await expect(
      api.events.create({ ...fields, calendarId: own.id }),
    ).rejects.toThrow("only see");
    session.user.id = owner.userId;
    expect(await eventsIn(home.id)).toHaveLength(1);
  });

  it("still takes events without an id, from older phone builds", async () => {
    const home = await createCalendar(db, owner, { name: "Old", color: "sky" });
    const first = await api.events.create(fieldsFor(home.id));
    const second = await api.events.create(fieldsFor(home.id));
    expect(second.id).not.toBe(first.id);
    expect(await eventsIn(home.id)).toHaveLength(2);
  });
});
