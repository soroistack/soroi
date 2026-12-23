import type { MemberColorId } from "@soroi/suite";
import type { AccessLevel } from "~/features/calendars/access";
import {
  boolean,
  index,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// The suite apps share one database. Calendar keeps its tables in its own schema.
export const calendarSchema = pgSchema("calendar");

// A calendar belongs to one person, not to a workspace. User ids point at Soroi Account's "auth"
// schema, without foreign keys. Only a share row lets another person see it.
export const calendar = calendarSchema.table(
  "calendar",
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid().notNull(),
    name: text().notNull(),
    color: text().$type<MemberColorId>().notNull(),
    // An iCal link (Google "secret address", Outlook, a sports schedule). The server downloads it
    // and replaces the calendar's events with its copy. Its events change only in the source.
    feedUrl: text(),
    feedSyncedAt: timestamp({ withTimezone: true }),
    feedError: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.ownerId)],
);

export const share = calendarSchema.table(
  "share",
  {
    calendarId: uuid()
      .notNull()
      .references(() => calendar.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    level: text().$type<Exclude<AccessLevel, "none">>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.calendarId, table.userId] }),
    index().on(table.userId),
  ],
);

// The calendars in one person's list. Active ones show in the views.
export const subscription = calendarSchema.table(
  "subscription",
  {
    userId: uuid().notNull(),
    calendarId: uuid()
      .notNull()
      .references(() => calendar.id, { onDelete: "cascade" }),
    active: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.calendarId] })],
);

// Per person. Rows exist only after the person changes a default.
export const viewer = calendarSchema.table("viewer", {
  userId: uuid().primaryKey(),
  notesActive: boolean().notNull().default(true),
  // ISO 3166 code of the country whose public holidays show, or null for none.
  holidayCountry: text(),
  holidaysActive: boolean().notNull().default(true),
});
