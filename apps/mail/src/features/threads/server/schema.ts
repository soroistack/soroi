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
import { PLACES } from "~/features/threads/places";
import { mailSchema } from "~/platform/mail-schema";

export const thread = mailSchema.table(
  "thread",
  {
    id: uuid().primaryKey(),
    mailboxId: uuid()
      .notNull()
      .references(() => mailbox.id, { onDelete: "cascade" }),
    place: text({ enum: PLACES }).notNull(),
    head: text().$type<Stored<string>>().notNull(),
    subjectKey: text().notNull(),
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
    id: uuid().primaryKey(),
    mailboxId: uuid()
      .notNull()
      .references(() => mailbox.id, { onDelete: "cascade" }),
    threadId: uuid()
      .notNull()
      .references(() => thread.id, { onDelete: "cascade" }),
    idKey: text().notNull(),
    refKeys: text().array().notNull(),
    gmailId: text(),
    head: text().$type<Stored<string>>().notNull(),
    text: text().$type<Stored<string>>().notNull(),
    html: text().$type<Stored<string>>(),
    files: text().$type<Stored<string>>().notNull(),
    hasFiles: boolean().notNull(),
    outgoing: boolean().notNull(),
    unread: boolean().notNull(),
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

export const spamSender = mailSchema.table(
  "spam_sender",
  {
    mailboxId: uuid()
      .notNull()
      .references(() => mailbox.id, { onDelete: "cascade" }),
    senderKey: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.mailboxId, table.senderKey] })],
);

export type Thread = typeof thread.$inferSelect;
export type Message = typeof message.$inferSelect;
export type { Place } from "~/features/threads/places";
