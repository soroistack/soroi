import { date, index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { client } from "~/features/projects/server/schema";
import { timeSchema } from "~/platform/time-schema";

// An invoiced period. Entries that start inside it cannot change.
export const lock = timeSchema.table(
  "lock",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    // Null locks every entry of the period, with or without a client.
    clientId: uuid().references(() => client.id, { onDelete: "cascade" }),
    startDate: date({ mode: "string" }).notNull(),
    endDate: date({ mode: "string" }).notNull(),
    // The period as instants, from the start of startDate to the end of endDate in the admin's time zone.
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    note: text().notNull().default(""),
    lockedBy: uuid().notNull(),
    lockedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId, table.startsAt)],
);
