import type { Stored } from "@soroi/encryption";
import {
  bigint,
  index,
  integer,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { mailbox } from "~/features/mailbox/server/schema";
import { mailSchema } from "~/platform/mail-schema";

/** One uploaded .mbox file. Its parts are sealed files: <mailbox id>/import/<id>/<number>. */
export const mailImport = mailSchema.table(
  "import",
  {
    id: uuid().primaryKey(),
    mailboxId: uuid()
      .notNull()
      .references(() => mailbox.id, { onDelete: "cascade" }),
    name: text().$type<Stored<string>>().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    // How many parts are stored. The browser goes on from here after a break.
    parts: integer().notNull().default(0),
    state: text({
      enum: ["uploading", "running", "done", "failed"],
    }).notNull(),
    readBytes: bigint({ mode: "number" }).notNull().default(0),
    added: integer().notNull().default(0),
    duplicates: integer().notNull().default(0),
    skipped: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.mailboxId, table.createdAt.desc())],
);

export type MailImport = typeof mailImport.$inferSelect;
