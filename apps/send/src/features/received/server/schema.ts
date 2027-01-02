import { index, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { sendSchema } from "~/platform/send-schema";

export const receivedEmail = sendSchema.table(
  "received_email",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    sesMessageId: text().notNull(),
    fromHeader: text().notNull(),
    to: text().array().notNull(),
    receivedFor: text().array().notNull(),
    subject: text(),
    text: text(),
    html: text(),
    messageId: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.sesMessageId, table.workspaceId),
    index().on(table.createdAt),
  ],
);

export type ReceivedEmailRow = typeof receivedEmail.$inferSelect;
