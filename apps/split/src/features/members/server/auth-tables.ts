import { pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Soroi Account owns these tables. Split only reads the columns its database role may see.
// The file name keeps them out of drizzle-kit, so Split never migrates them.
const authSchema = pgSchema("auth");

export const authUser = authSchema.table("users", {
  id: uuid().primaryKey(),
  name: text(),
  email: text().notNull(),
  emailVerifiedAt: timestamp({ withTimezone: true }),
});

export const authMember = authSchema.table("members", {
  workspaceId: uuid().notNull(),
  userId: uuid().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
});
