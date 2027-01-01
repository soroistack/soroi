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
    senderId: uuid().references(() => mailbox.id, { onDelete: "set null" }),
    content: text().$type<Stored<string>>().notNull(),
    replyToId: uuid().references(() => message.id, { onDelete: "set null" }),
    sendingAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.mailboxId, table.updatedAt.desc())],
);

export const draftFile = mailSchema.table(
  "draft_file",
  {
    id: uuid().primaryKey(),
    draftId: uuid()
      .notNull()
      .references(() => draft.id, { onDelete: "cascade" }),
    head: text().$type<Stored<string>>().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.draftId)],
);

export type Draft = typeof draft.$inferSelect;
