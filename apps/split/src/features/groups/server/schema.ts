import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { changedIn } from "~/platform/xid8";

// The suite apps share one database. Split keeps its tables in its own schema.
export const splitSchema = pgSchema("split");

// User ids point at Soroi Account's "auth" schema, without foreign keys.
// A group belongs to the people linked in it, not to a workspace.
export const group = splitSchema.table(
  "group",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    // ISO 4217 code. Every amount in the group is in this currency.
    currency: text().notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    xid: changedIn(),
  },
  (table) => [index().on(table.updatedAt)],
);

// Someone who shares costs in a group. userId links a Soroi account, which then sees the group; a guest has none.
// email is set while an invite waits. Signing in with that e-mail links userId; joining or changing something in the group clears email.
export const person = splitSchema.table(
  "person",
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid()
      .notNull()
      .references(() => group.id, { onDelete: "cascade" }),
    name: text().notNull(),
    userId: uuid(),
    email: text(),
    position: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    xid: changedIn(),
  },
  (table) => [
    index().on(table.groupId, table.position),
    index()
      .on(table.userId)
      .where(sql`${table.userId} is not null`),
    uniqueIndex()
      .on(table.groupId, table.userId)
      .where(sql`${table.userId} is not null`),
    index()
      .on(table.email)
      .where(sql`${table.email} is not null`),
  ],
);
