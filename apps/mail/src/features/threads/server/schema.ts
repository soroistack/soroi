import type { Stored } from "@soroi/encryption";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { mailbox } from "~/features/mailbox/server/schema";
import { mailSchema } from "~/platform/mail-schema";

export const thread = mailSchema.table(
  "thread",
  {
    id: uuid().primaryKey(),
    mailboxId: uuid()
      .notNull()
      .references(() => mailbox.id, { onDelete: "cascade" }),
    place: text({ enum: ["inbox", "archive", "trash"] }).notNull(),
    // ThreadHead as JSON: subject, people and preview, so a list opens one value per row.
    head: text().$type<Stored<string>>().notNull(),
    // Hash of the subject without "Re:". It finds the thread of an answer to a mail we started.
    subjectKey: text().notNull(),
    // Gmail's own thread id in hex, from Takeout or from sending.
    gmailThreadId: text(),
    unread: integer().notNull().default(0),
    messages: integer().notNull().default(0),
    hasFiles: boolean().notNull().default(false),
    lastMessageAt: timestamp({ withTimezone: true }).notNull(),
    lastSentAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index().on(table.mailboxId, table.place, table.lastMessageAt.desc()),
    index().on(table.mailboxId, table.lastSentAt.desc()),
    index().on(table.mailboxId, table.subjectKey),
    unique().on(table.mailboxId, table.gmailThreadId),
  ],
);

export const message = mailSchema.table(
  "message",
  {
    // Also the name of the raw message in the file store: <mailbox id>/<message id>.
    id: uuid().primaryKey(),
    mailboxId: uuid()
      .notNull()
      .references(() => mailbox.id, { onDelete: "cascade" }),
    threadId: uuid()
      .notNull()
      .references(() => thread.id, { onDelete: "cascade" }),
    // Hash of the Message-ID, or of the whole message when it has none. Leaves duplicates out.
    idKey: text().notNull(),
    // Hashes of the Message-IDs this message answers.
    refKeys: text().array().notNull(),
    gmailId: text(),
    // MessageHead as JSON: addresses, subject and ids.
    head: text().$type<Stored<string>>().notNull(),
    text: text().$type<Stored<string>>().notNull(),
    // As it came. It is cleaned each time it is shown.
    html: text().$type<Stored<string>>(),
    // MessageFile[] as JSON. The bytes are in the raw message.
    files: text().$type<Stored<string>>().notNull(),
    hasFiles: boolean().notNull(),
    outgoing: boolean().notNull(),
    unread: boolean().notNull(),
    // Whether the sender's domain vouches for the mail. Null: not checked, like imported mail.
    senderCheck: text({ enum: ["pass", "fail"] }),
    size: bigint({ mode: "number" }).notNull(),
    at: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [
    unique().on(table.mailboxId, table.idKey),
    unique().on(table.mailboxId, table.gmailId),
    index().on(table.threadId, table.at),
    index().on(table.mailboxId, table.at.desc(), table.id),
    index()
      .using("gin", table.refKeys)
      .where(sql`cardinality(ref_keys) > 0`),
  ],
);

export const label = mailSchema.table(
  "label",
  {
    id: uuid().primaryKey(),
    mailboxId: uuid()
      .notNull()
      .references(() => mailbox.id, { onDelete: "cascade" }),
    name: text().$type<Stored<string>>().notNull(),
    nameKey: text().notNull(),
  },
  (table) => [unique().on(table.mailboxId, table.nameKey)],
);

export const threadLabel = mailSchema.table(
  "thread_label",
  {
    threadId: uuid()
      .notNull()
      .references(() => thread.id, { onDelete: "cascade" }),
    labelId: uuid()
      .notNull()
      .references(() => label.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.threadId, table.labelId] }),
    index().on(table.labelId),
  ],
);

export type Thread = typeof thread.$inferSelect;
export type Message = typeof message.$inferSelect;
export type Place = Thread["place"];
