import {
  integer,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sendSchema } from "~/platform/send-schema";

// Recipients accepted per key or workspace in one minute or one day.
export const rateWindow = sendSchema.table(
  "rate_window",
  {
    // "key:<id>:minute", "workspace:<id>:day".
    bucket: text().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    used: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.bucket, table.startedAt] })],
);

// Holds a domain that bounced or was reported too often.
export const senderPause = sendSchema.table(
  "sender_pause",
  {
    workspaceId: uuid().notNull(),
    domain: text().notNull(),
    // Null after somebody resumed sending.
    pausedAt: timestamp({ withTimezone: true }),
    reason: text().notNull(),
    // Only e-mails after this moment count for the next pause.
    countFrom: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.domain] })],
);
