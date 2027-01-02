import { text, uuid } from "drizzle-orm/pg-core";
import { campaignsSchema } from "~/platform/campaigns-schema";

export const sender = campaignsSchema.table("sender", {
  workspaceId: uuid().primaryKey(),
  sendKey: text(),
  webhookSecret: text(),
  fromName: text().notNull().default(""),
  fromAddress: text().notNull().default(""),
  replyTo: text().notNull().default(""),
  postalAddress: text().notNull().default(""),
});

export type SenderRow = typeof sender.$inferSelect;
