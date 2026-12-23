import type { Stored } from "@soroi/encryption";
import { bigint, index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { mailbox } from "~/features/mailbox/server/schema";
import { message } from "~/features/threads/server/schema";
import { mailSchema } from "~/platform/mail-schema";

export const draft = mailSchema.table(
  "draft",
  {
    id: uuid().primaryKey(),
    mailboxId: uuid()
      .notNull()
      .references(() => mailbox.id, { onDelete: "cascade" }),
    // DraftContent as JSON: addresses, subject and text.
    content: text().$type<Stored<string>>().notNull(),
    // The message this draft answers. A forward has none.
    replyToId: uuid().references(() => message.id, { onDelete: "set null" }),
    // Set while Gmail gets the message, so two clicks send it once.
    sendingAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.mailboxId, table.updatedAt.desc())],
);

export const draftFile = mailSchema.table(
  "draft_file",
  {
    // Also the name of the bytes in the file store: <mailbox id>/draft/<id>.
    id: uuid().primaryKey(),
    draftId: uuid()
      .notNull()
      .references(() => draft.id, { onDelete: "cascade" }),
    // Name and type as JSON.
    head: text().$type<Stored<string>>().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.draftId)],
);

export type Draft = typeof draft.$inferSelect;
