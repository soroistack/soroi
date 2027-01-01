import type { EventKind } from "~/features/events/kind";
import type { Repeat } from "~/features/events/repeat";
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { calendar, calendarSchema } from "~/features/calendars/server/schema";

export const event = calendarSchema.table(
  "event",
  {
    id: uuid().primaryKey().defaultRandom(),
    calendarId: uuid()
      .notNull()
      .references(() => calendar.id, { onDelete: "cascade" }),
    // For a birthday the title is the person's name.
    kind: text().$type<EventKind>().notNull().default("event"),
    // Birthdays only. Without a known year the birthday starts in BIRTHDAY_BASE_YEAR and shows no age.
    birthYearKnown: boolean().notNull().default(false),
    title: text().notNull(),
    // A whole-day event starts at 00:00 UTC of its first day and ends at 00:00 UTC after its last day.
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    allDay: boolean().notNull().default(false),
    repeat: text().$type<Repeat>().notNull().default("none"),
    // The last day a repeat may start on, in the time zone of the person who saved it.
    repeatUntil: date({ mode: "string" }),
    // Every n days, weeks, months or years.
    repeatEvery: integer().notNull().default(1),
    // Weekly only: ISO weekdays, 1 is Monday. Empty means the weekday of the first start.
    repeatWeekdays: integer()
      .array()
      .notNull()
      .default(sql`'{}'::integer[]`),
    // The series ends after this many times. Null for no limit.
    repeatCount: integer(),
    location: text().notNull().default(""),
    notes: text().notNull().default(""),
    // The id in the app the event was imported from, so a second import updates it.
    importId: text(),
    importedAt: timestamp({ withTimezone: true }),
    createdBy: uuid().notNull(),
    updatedBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.calendarId, table.startsAt),
    index().on(table.calendarId, table.importId),
  ],
);
