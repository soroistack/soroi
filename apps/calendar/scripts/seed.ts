import { TZDate } from "@date-fns/tz";
import { sql } from "drizzle-orm";
import { BIRTHDAY_BASE_YEAR } from "~/features/events/kind";
import { addDays, todayIn, utcOfKey, weekday } from "~/features/views/days";
import { db, pool } from "~/platform/db";
import {
  calendar,
  event,
  share,
  subscription,
  viewer,
} from "~/platform/schema";

// Demo calendars for three people in Acme, with events in the current week (Europe/Tallinn).
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
// Fixed ids make a second run replace the demo data and keep links stable.
const WORKSPACE = "Acme";
const ZONE = "Europe/Tallinn";

const id = (n: number) =>
  `ca1e0000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const ids = {
  work: id(1),
  home: id(2),
  jaan: id(3),
  offsite: id(4),
  liis: id(5),
};

const [workspace] = (
  await db.execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
).rows;
const people = (
  await db.execute<{ id: string; email: string }>(
    sql`select id, email from auth.users where email in ('mari@soroi.test', 'jaan@soroi.test', 'liis@soroi.test')`,
  )
).rows;
const user = (email: string) => people.find((row) => row.email === email)?.id;
const mari = user("mari@soroi.test");
const jaan = user("jaan@soroi.test");
const liis = user("liis@soroi.test");
if (!workspace || !mari || !jaan || !liis) {
  throw new Error(
    "No Acme workspace or demo people. Run `pnpm seed` in apps/account first.",
  );
}

const monday = addDays(todayIn(ZONE), -weekday(todayIn(ZONE)));
// A wall-clock time on a day of this week, in Tallinn.
const at = (dayOffset: number, time: string) => {
  const [y, m, d] = addDays(monday, dayOffset).split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const [h, min] = time.split(":").map(Number) as [number, number];
  return new Date(new TZDate(y, m - 1, d, h, min, ZONE).getTime());
};
const wholeDays = (dayOffset: number, days = 1) => ({
  startsAt: utcOfKey(addDays(monday, dayOffset)),
  endsAt: utcOfKey(addDays(monday, dayOffset + days)),
  allDay: true,
});
// A birthday on a day of this week. Without a year of birth it is stored in the base year.
const birthday = (dayOffset: number, born: number | null) => {
  const day = `${born ?? BIRTHDAY_BASE_YEAR}${addDays(monday, dayOffset).slice(4)}`;
  return {
    kind: "birthday" as const,
    birthYearKnown: born !== null,
    startsAt: utcOfKey(day),
    endsAt: utcOfKey(addDays(day, 1)),
    allDay: true,
    repeat: "yearly" as const,
  };
};

const timed = (dayOffset: number, from: string, to: string) => ({
  startsAt: at(dayOffset, from),
  endsAt: at(dayOffset, to),
  allDay: false,
});

const calendars = [
  {
    id: ids.work,
    ownerId: mari,
    name: "Work",
    color: "sky",
  },
  {
    id: ids.home,
    ownerId: mari,
    name: "Home",
    color: "rose",
  },
  {
    id: ids.jaan,
    ownerId: jaan,
    name: "Jaan",
    color: "teal",
  },
  {
    id: ids.offsite,
    ownerId: liis,
    name: "Team events",
    color: "amber",
  },
  {
    id: ids.liis,
    ownerId: liis,
    name: "Private",
    color: "indigo",
  },
] as const;

const events = [
  {
    calendarId: ids.work,
    title: "Standup",
    ...timed(0, "09:30", "09:45"),
    repeat: "daily" as const,
    repeatUntil: addDays(monday, 4),
  },
  {
    calendarId: ids.work,
    title: "Design review",
    ...timed(1, "13:00", "14:30"),
    location: "Room 2",
  },
  {
    calendarId: ids.work,
    title: "1:1 with Jaan",
    ...timed(2, "10:00", "11:00"),
  },
  {
    calendarId: ids.work,
    title: "Sprint planning",
    ...timed(3, "15:00", "16:00"),
    repeat: "weekly" as const,
  },
  {
    calendarId: ids.work,
    title: "Release check",
    ...timed(4, "11:00", "12:00"),
  },
  {
    calendarId: ids.home,
    title: "Dentist",
    ...timed(2, "10:30", "11:30"),
    location: "Kadriorg clinic",
  },
  { calendarId: ids.home, title: "Mum", ...birthday(3, 1962) },
  { calendarId: ids.home, title: "Liis Mets", ...birthday(12, null) },
  { calendarId: ids.home, title: "Market", ...timed(5, "10:00", "12:00") },
  {
    calendarId: ids.home,
    title: "Dinner with Liis",
    ...timed(6, "18:00", "19:30"),
  },
  { calendarId: ids.jaan, title: "Client call", ...timed(1, "09:00", "10:00") },
  { calendarId: ids.jaan, title: "Code review", ...timed(2, "14:00", "15:00") },
  {
    calendarId: ids.offsite,
    title: "Team day in Tartu",
    ...wholeDays(3, 2),
    location: "Tartu",
  },
  { calendarId: ids.liis, title: "Gym", ...timed(0, "18:00", "19:00") },
];

const owner = (calendarId: string) =>
  calendars.find((row) => row.id === calendarId)!.ownerId;

await db.transaction(async (tx) => {
  await tx.delete(calendar).where(sql`${calendar.id} in ${Object.values(ids)}`);
  await tx.insert(calendar).values([...calendars]);
  // Mari shares Home with Jaan; Jaan lets Mari change his calendar. Work and Team events go to
  // the others one by one: a calendar is never shared with a whole workspace.
  await tx.insert(share).values([
    { calendarId: ids.home, userId: jaan, level: "view" },
    { calendarId: ids.jaan, userId: mari, level: "edit" },
    { calendarId: ids.work, userId: jaan, level: "view" },
    { calendarId: ids.work, userId: liis, level: "view" },
    { calendarId: ids.offsite, userId: mari, level: "view" },
    { calendarId: ids.offsite, userId: jaan, level: "view" },
  ]);
  // Everyone lists their own calendars. Mari also lists the team events; Jaan's calendar waits for her to add it.
  await tx
    .insert(subscription)
    .values([
      ...calendars.map((row) => ({ userId: row.ownerId, calendarId: row.id })),
      { userId: mari, calendarId: ids.offsite },
    ]);
  // Mari sees the public holidays of Estonia.
  await tx
    .insert(viewer)
    .values({ userId: mari, holidayCountry: "EE" })
    .onConflictDoUpdate({
      target: viewer.userId,
      set: { holidayCountry: "EE", holidaysActive: true },
    });
  await tx.insert(event).values(
    events.map((row) => ({
      repeat: "none" as const,
      repeatUntil: null,
      location: "",
      notes: "",
      ...row,
      createdBy: owner(row.calendarId),
      updatedBy: owner(row.calendarId),
    })),
  );
});

await pool.end();
console.info(
  `Seeded ${calendars.length} calendars and ${events.length} events in ${WORKSPACE}.`,
);
