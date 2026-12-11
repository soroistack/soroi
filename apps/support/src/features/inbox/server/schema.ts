import { sql } from "drizzle-orm";
import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import { supportSchema } from "~/platform/support-schema";

// One inbox per workspace, made on first use.
export const inbox = supportSchema.table("inbox", {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid().notNull().unique(),
  // Shown to customers in the chat widget and as the sender name of e-mails.
  name: text().notNull(),
  greeting: text().notNull(),
  // Public: it sits in the script tag on the customer's site.
  publicKey: text().notNull().unique(),
  // The inbox address is <email_name>@INBOUND_EMAIL_DOMAIN.
  emailName: text().notNull().unique(),
  // New questions are e-mailed here. Null sends no notices.
  notifyEmail: text(),
  // Sites that may embed the widget, as origins. Empty allows every site.
  allowedOrigins: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export type InboxRow = typeof inbox.$inferSelect;
