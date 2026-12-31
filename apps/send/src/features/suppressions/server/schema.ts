import { text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { sendSchema } from "~/platform/send-schema";

export const SUPPRESSION_REASONS = ["bounced", "complained", "manual"] as const;
export type SuppressionReason = (typeof SUPPRESSION_REASONS)[number];

export const suppression = sendSchema.table(
  "suppression",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    address: text().notNull(),
    reason: text({ enum: SUPPRESSION_REASONS }).notNull(),
    // The e-mail that bounced or was reported. Null for a manual entry.
    emailId: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.workspaceId, table.address)],
);

export type SuppressionRow = typeof suppression.$inferSelect;
