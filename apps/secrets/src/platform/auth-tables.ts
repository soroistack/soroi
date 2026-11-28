import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Read-only view of tables that @kaaarel/auth owns and migrates. drizzle-kit does not see this file.
// Kura reads names here because people who left a workspace are no longer in members().
const authSchema = pgSchema("auth");

export const authUser = authSchema.table("users", {
  id: uuid().primaryKey(),
  email: text().notNull(),
  name: text(),
});
