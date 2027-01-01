import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

export const authUser = pgSchema("auth").table("users", {
  id: uuid().primaryKey(),
  email: text().notNull(),
});
