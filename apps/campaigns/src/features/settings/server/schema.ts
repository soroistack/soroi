import { text, uuid } from "drizzle-orm/pg-core";
import { campaignsSchema } from "~/platform/campaigns-schema";

// How a workspace sends: its connection to Soroi Send, and who its mail comes from.
export const sender = campaignsSchema.table("sender", {
  workspaceId: uuid().primaryKey(),
  // Both encrypted, see encryption.ts.
  sendKey: text(),
  webhookSecret: text(),
  fromName: text().notNull().default(""),
  fromAddress: text().notNull().default(""),
  replyTo: text().notNull().default(""),
  postalAddress: text().notNull().default(""),
  accent: text().notNull().default("#1f6f54"),
});

export type SenderRow = typeof sender.$inferSelect;
