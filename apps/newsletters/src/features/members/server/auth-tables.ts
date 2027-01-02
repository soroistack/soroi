import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

const authSchema = pgSchema("auth");

export const authMember = authSchema.table("members", {
  workspaceId: uuid().notNull(),
  userId: uuid().notNull(),
  role: text().notNull(),
});
