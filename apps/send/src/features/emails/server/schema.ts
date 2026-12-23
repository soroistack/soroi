import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { EMAIL_STATUSES, EVENT_TYPES } from "~/features/emails/email-status";
import { sendSchema } from "~/platform/send-schema";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export type EmailTag = { name: string; value: string };

export const email = sendSchema.table(
  "email",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    // Null for a test e-mail from the app itself.
    keyId: uuid(),
    fromHeader: text().notNull(),
    fromDomain: text().notNull(),
    to: text().array().notNull(),
    cc: text().array().notNull(),
    bcc: text().array().notNull(),
    replyTo: text().array().notNull(),
    subject: text().notNull(),
    // Deleted 30 days after sending: a body can hold a password reset link.
    text: text(),
    html: text(),
    headers: jsonb().$type<Record<string, string>>().notNull(),
    tags: jsonb().$type<EmailTag[]>().notNull(),
    // Never tried again when it may have gone out already.
    sendOnce: boolean().notNull().default(false),
    status: text({ enum: EMAIL_STATUSES }).notNull().default("queued"),
    scheduledAt: timestamp({ withTimezone: true }),
    nextAttemptAt: timestamp({ withTimezone: true }).notNull(),
    attempts: integer().notNull().default(0),
    lastError: text(),
    sesMessageId: text().unique(),
    sentAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.workspaceId, table.createdAt),
    index().on(table.status, table.nextAttemptAt),
  ],
);

// Deleted once SES has the e-mail.
export const emailAttachment = sendSchema.table(
  "email_attachment",
  {
    id: uuid().primaryKey().defaultRandom(),
    emailId: uuid()
      .notNull()
      .references(() => email.id, { onDelete: "cascade" }),
    filename: text().notNull(),
    contentType: text(),
    contentId: text(),
    content: bytea().notNull(),
  },
  (table) => [index().on(table.emailId)],
);

export type EventDetail = {
  // "Permanent", "Transient" or "Undetermined" for a bounce.
  kind?: string;
  reason?: string;
  message?: string;
};

export const emailEvent = sendSchema.table(
  "email_event",
  {
    id: uuid().primaryKey().defaultRandom(),
    emailId: uuid()
      .notNull()
      .references(() => email.id, { onDelete: "cascade" }),
    workspaceId: uuid().notNull(),
    type: text({ enum: EVENT_TYPES }).notNull(),
    // Empty when the event is about the whole e-mail.
    recipient: text().notNull().default(""),
    detail: jsonb().$type<EventDetail>().notNull(),
    happenedAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [
    // SNS can deliver one event twice. The second one changes nothing.
    unique().on(table.emailId, table.type, table.recipient),
    index().on(table.workspaceId, table.happenedAt),
  ],
);

export const idempotencyKey = sendSchema.table(
  "idempotency_key",
  {
    workspaceId: uuid().notNull(),
    key: text().notNull(),
    bodyHash: text().notNull(),
    emailIds: uuid().array().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.workspaceId, table.key)],
);

export type EmailRow = typeof email.$inferSelect;
export type EmailEventRow = typeof emailEvent.$inferSelect;
export type AttachmentRow = typeof emailAttachment.$inferSelect;
