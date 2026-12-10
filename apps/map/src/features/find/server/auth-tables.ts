import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Soroi Account owns this table. Map only reads names and e-mails of people who share with each other.
// The file name keeps it out of drizzle-kit, so Map never migrates it.
const authSchema = pgSchema("auth");

export const authUser = authSchema.table("users", {
  id: uuid().primaryKey(),
  name: text(),
  email: text().notNull(),
});
