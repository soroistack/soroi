import { text, uuid } from "drizzle-orm/pg-core";
import { newslettersSchema } from "~/platform/newsletters-schema";

export const sender = newslettersSchema.table("sender", {
  workspaceId: uuid().primaryKey(),
  sendKey: text(),
  webhookSecret: text(),
  fromName: text().notNull().default(""),
  fromAddress: text().notNull().default(""),
  replyTo: text().notNull().default(""),
  postalAddress: text().notNull().default(""),
});

export type SenderRow = typeof sender.$inferSelect;
