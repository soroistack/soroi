import type { Stored } from "@soroi/encryption";
import { integer, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { mailSchema } from "~/platform/mail-schema";

export const mailbox = mailSchema.table(
  "mailbox",
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    number: integer().notNull(),
    address: text().$type<Stored<string>>().notNull(),
    inboundName: text().notNull().unique(),
    lookupKey: text().$type<Stored<string>>().notNull(),
    google: text().$type<Stored<string>>(),
    googleLostAt: timestamp({ withTimezone: true }),
    forwarding: text().$type<Stored<string>>(),
    lastInboundAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.userId, table.number)],
);

export type Mailbox = typeof mailbox.$inferSelect;
