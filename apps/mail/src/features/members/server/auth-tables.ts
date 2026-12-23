import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Soroi Account owns this table. Mail only reads the columns its database role may see.
// The file name keeps it out of drizzle-kit, so Mail never migrates it.
export const authMember = pgSchema("auth").table("members", {
  workspaceId: uuid().notNull(),
  userId: uuid().notNull(),
  role: text().notNull(),
});
