import type { ChannelKind } from "~/features/channels/channel-kinds";
import { sql } from "drizzle-orm";
import {
  index,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { inbox } from "~/features/inbox/server/schema";
import { supportSchema } from "~/platform/support-schema";

// A Facebook Page, an Instagram account or a WhatsApp number that sends its customer messages to the inbox.
export const channel = supportSchema.table(
  "channel",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    inboxId: uuid()
      .notNull()
      .references(() => inbox.id, { onDelete: "cascade" }),
    kind: text().$type<ChannelKind>().notNull(),
    // The account's id in Meta's webhooks: Page, Instagram account or phone number id.
    externalId: text().notNull(),
    // What holds the webhook subscription: the Page, also for Instagram, or the WhatsApp Business account.
    accountId: text().notNull(),
    name: text().notNull(),
    handle: text(),
    // AES-256-GCM. Null means disconnected: the row stays, so its conversations continue after a new connect.
    tokenEncrypted: text(),
    // Why sending stopped, in words for the settings page.
    problem: text(),
    connectedBy: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One account belongs to one workspace at a time.
    uniqueIndex()
      .on(table.kind, table.externalId)
      .where(sql`${table.tokenEncrypted} is not null`),
    uniqueIndex().on(table.workspaceId, table.kind, table.externalId),
    index().on(table.accountId),
  ],
);

// Messages that the customer took back before they came in: Meta does not keep the order.
export const channelUnsent = supportSchema.table(
  "channel_unsent",
  {
    channelId: uuid()
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    // The message id at Meta.
    externalId: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.channelId, table.externalId] })],
);

export type ChannelRow = typeof channel.$inferSelect;
