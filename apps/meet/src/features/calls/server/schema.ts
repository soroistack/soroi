import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import { meetSchema } from "~/platform/meet-schema";

// A call that Soroi Chat started in a channel or a direct message. It is not a meeting: Meet's list,
// Meet's MCP tools and Calendar read only `meeting`, so people outside the chat never see its link.
export const chatCall = meetSchema.table("chat_call", {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid().notNull(),
  createdBy: uuid().notNull(),
  code: text().notNull().unique(),
  title: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
