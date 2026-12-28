import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Soroi Account owns this table. Send only reads the columns its database role may see.
// The file name keeps it out of drizzle-kit, so Send never migrates it.
const authSchema = pgSchema("auth");

export const authMember = authSchema.table("members", {
  workspaceId: uuid().notNull(),
  userId: uuid().notNull(),
  role: text().notNull(),
});
