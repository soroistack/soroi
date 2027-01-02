import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Soroi Account owns these tables. Ads only reads the columns its database role may see.
// The file name keeps it out of drizzle-kit, so Ads never migrates it.
const authSchema = pgSchema("auth");

export const authUser = authSchema.table("users", {
  id: uuid().primaryKey(),
  name: text(),
  email: text().notNull(),
});

export const authMember = authSchema.table("members", {
  workspaceId: uuid().notNull(),
  userId: uuid().notNull(),
  role: text().notNull(),
});
