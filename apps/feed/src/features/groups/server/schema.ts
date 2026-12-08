import { sql } from "drizzle-orm";
import {
  index,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// The suite apps share one database. Feed keeps its tables in its own schema.
export const feedSchema = pgSchema("feed");

// User ids point at Soroi Account's "auth" schema, without foreign keys.
// A group belongs to its members, not to a workspace.
export const group = feedSchema.table("group", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  createdBy: uuid().notNull(),
  // The secret of the invite link. A new link replaces it, so the old one stops working.
  inviteToken: text().notNull().unique(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const ROLES = ["owner", "member"] as const;
export type Role = (typeof ROLES)[number];

// userId is set for a Soroi account in the group. email is set while an e-mail invite waits.
// Signing in with that e-mail sets userId and clears email.
export const member = feedSchema.table(
  "member",
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid()
      .notNull()
      .references(() => group.id, { onDelete: "cascade" }),
    userId: uuid(),
    email: text(),
    role: text({ enum: ROLES }).notNull().default("member"),
    addedBy: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.groupId),
    index()
      .on(table.userId)
      .where(sql`${table.userId} is not null`),
    uniqueIndex()
      .on(table.groupId, table.userId)
      .where(sql`${table.userId} is not null`),
    uniqueIndex()
      .on(table.groupId, table.email)
      .where(sql`${table.email} is not null`),
  ],
);
