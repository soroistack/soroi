import type { Stored } from "@soroi/encryption";
import { text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { mailSchema } from "~/platform/mail-schema";

/** One person in one workspace. Nobody else reads it, workspace owners neither. */
export const mailbox = mailSchema.table(
  "mailbox",
  {
    id: uuid().primaryKey(),
    workspaceId: uuid().notNull(),
    userId: uuid().notNull(),
    // The secret part of the forwarding address: <inbound_name>@MAIL_INBOUND_DOMAIN.
    inboundName: text().notNull().unique(),
    // Hashes the Message-IDs, subjects and label names that SQL must look up.
    lookupKey: text().$type<Stored<string>>().notNull(),
    // GoogleAccount as JSON, with the refresh token.
    google: text().$type<Stored<string>>(),
    // Set when Google refuses the refresh token. The person connects again.
    googleLostAt: timestamp({ withTimezone: true }),
    // ForwardingRequest as JSON: what Google's confirmation mail said.
    forwarding: text().$type<Stored<string>>(),
    lastInboundAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.workspaceId, table.userId)],
);

export type Mailbox = typeof mailbox.$inferSelect;
