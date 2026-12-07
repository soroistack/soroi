import { pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Soroi Account owns these tables. Split only reads the columns its database role may see,
// and writes invites through @soroi/auth.
// The file name keeps them out of drizzle-kit, so Split never migrates them.
const authSchema = pgSchema("auth");

export const authUser = authSchema.table("users", {
  id: uuid().primaryKey(),
  name: text(),
  email: text().notNull(),
});

export const authMember = authSchema.table("members", {
  workspaceId: uuid().notNull(),
  userId: uuid().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
});

// Split deletes the invite of a person who is removed before they join.
export const authInvite = authSchema.table("invites", {
  id: text().primaryKey(),
  workspaceId: uuid().notNull(),
  email: text().notNull(),
});
