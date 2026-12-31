import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Soroi Account owns these tables. APIs only reads the columns its database role may see.
// The file name keeps them out of drizzle-kit, so APIs never migrates them.
const authSchema = pgSchema("auth");

export const authMember = authSchema.table("members", {
  workspaceId: uuid().notNull(),
  userId: uuid().notNull(),
  role: text().notNull(),
});

export const authUser = authSchema.table("users", {
  id: uuid().notNull(),
  name: text(),
  email: text().notNull(),
});
