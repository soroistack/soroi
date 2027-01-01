import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Read-only view of the users and members that Soroi Account owns and migrates. drizzle-kit does not see this file.
// Queries join it for author and editor names.
const authSchema = pgSchema("auth");

export const authUser = authSchema.table("users", {
  id: uuid().primaryKey(),
  email: text().notNull(),
  name: text(),
});

export const authMember = authSchema.table("members", {
  workspaceId: uuid().notNull(),
  userId: uuid().notNull(),
});
