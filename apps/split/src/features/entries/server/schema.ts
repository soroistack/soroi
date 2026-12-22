import {
  bigint,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { group, person, splitSchema } from "~/features/groups/server/schema";
import { changedIn } from "~/platform/xid8";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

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
    // A payment the receiver confirmed they got. An edit to its amount or people clears it.
    confirmedAt: timestamp({ withTimezone: true }),
    confirmedBy: uuid(),
    // Goes up on every edit, delete and restore. An edit names the revision it started from.
    revision: integer().notNull().default(1),
    // The device of the last change over sync. Its own queued edits never conflict with each other.
    clientId: text(),
    xid: changedIn(),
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

// The photo of a receipt, one per entry. It lives in Postgres, so Split needs no object storage.
export const receipt = splitSchema.table("receipt", {
  id: uuid().primaryKey().defaultRandom(),
  entryId: uuid()
    .notNull()
    .unique()
    .references(() => entry.id, { onDelete: "cascade" }),
  mime: text().notNull(),
  bytes: bytea().notNull(),
  createdBy: uuid().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
