import {
  bigint,
  date,
  doublePrecision,
  index,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { group, person, splitSchema } from "~/features/groups/server/schema";

// An expense, or a payment from one person to another. Amounts are in the group's minor unit.
export const entry = splitSchema.table(
  "entry",
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid()
      .notNull()
      .references(() => group.id, { onDelete: "cascade" }),
    kind: text().$type<"expense" | "payment">().notNull(),
    title: text().notNull(),
    amount: bigint({ mode: "number" }).notNull(),
    day: date({ mode: "string" }).notNull(),
    splitMode: text()
      .$type<"equal" | "exact" | "percent" | "shares">()
      .notNull(),
    note: text().notNull().default(""),
    createdBy: uuid().notNull(),
    updatedBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // Deleted entries stay for undo and count nowhere.
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index().on(table.groupId, table.day)],
);

// One row per person in an entry: what they paid and what they owe.
// weight keeps what was typed for percent and shares, so the form opens as it was saved.
export const share = splitSchema.table(
  "share",
  {
    entryId: uuid()
      .notNull()
      .references(() => entry.id, { onDelete: "cascade" }),
    personId: uuid()
      .notNull()
      .references(() => person.id, { onDelete: "restrict" }),
    paid: bigint({ mode: "number" }).notNull().default(0),
    owed: bigint({ mode: "number" }).notNull().default(0),
    weight: doublePrecision(),
  },
  (table) => [
    primaryKey({ columns: [table.entryId, table.personId] }),
    index().on(table.personId),
  ],
);
