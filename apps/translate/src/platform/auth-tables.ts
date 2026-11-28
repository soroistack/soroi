import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Read-only view of the users that Soroi Account owns and migrates. drizzle-kit does not see this file.
// Queries join it for author and editor names.
export const authUser = pgSchema("auth").table("users", {
  id: uuid().primaryKey(),
  email: text().notNull(),
  name: text(),
});
