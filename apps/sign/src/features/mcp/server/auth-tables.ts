import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Soroi Account owns this table. Sign only reads the name and e-mail of the agent's person.
// The file name keeps it out of drizzle-kit, so Sign never migrates it.
const authSchema = pgSchema("auth");

export const authUser = authSchema.table("users", {
  id: uuid().primaryKey(),
  name: text(),
  email: text().notNull(),
});
