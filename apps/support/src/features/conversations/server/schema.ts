import type {
  AttachmentType,
  ChannelKind,
} from "~/features/channels/channel-kinds";
import {
  boolean,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { channel } from "~/features/channels/server/schema";
import { inbox } from "~/features/inbox/server/schema";
import { supportSchema } from "~/platform/support-schema";

export const CONVERSATION_STATUSES = ["open", "closed"] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

export const conversation = supportSchema.table(
  "conversation",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    inboxId: uuid()
      .notNull()
      .references(() => inbox.id, { onDelete: "cascade" }),
    // #1, #2, ... per workspace. Links and MCP tools use it.
    number: integer().notNull(),
    subject: text().notNull(),
    status: text().$type<ConversationStatus>().notNull().default("open"),
    assigneeId: uuid(),
    customerName: text(),
    customerEmail: text(),
    // sha256 of the widget's visitor token. Only that browser sees the conversation in the widget.
    visitorHash: text(),
    // Where the question came in: the chat widget, e-mail or a connected channel.
    channel: text().$type<"chat" | "email" | ChannelKind>().notNull(),
    channelId: uuid().references(() => channel.id, { onDelete: "set null" }),
    // The customer's id on the channel. Meta gives each Page its own id for the same person.
    customerRef: text(),
    customerHandle: text(),
    // On Meta's servers. The address stops working after a few days.
    customerAvatarUrl: text(),
    // The customer's newest message on this channel, in any conversation. The reply window counts from it.
    lastCustomerMessageAt: timestamp({ withTimezone: true }),
    pageUrl: text(),
    // Secret part of the reply address <email_name>+<reply_key>@... that threads e-mail replies.
    replyKey: text().notNull().unique(),
    // The customer's last e-mail, so the team's reply threads under it in their mail app.
    lastEmailMessageId: text(),
    // True while the customer's message is the last one in an open conversation.
    waiting: boolean().notNull().default(true),
    preview: text().notNull().default(""),
    lastMessageAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex().on(table.workspaceId, table.number),
    index().on(table.workspaceId, table.status, table.lastMessageAt),
    index().on(table.inboxId, table.visitorHash),
    index().on(table.channelId, table.customerRef),
  ],
);

export const message = supportSchema.table(
  "message",
  {
    id: uuid().primaryKey().defaultRandom(),
    conversationId: uuid()
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    workspaceId: uuid().notNull(),
    author: text().$type<"customer" | "team">().notNull(),
    // The team member who wrote a team message.
    authorId: uuid(),
    // The agent's client name when the reply came over MCP.
    via: text(),
    source: text().$type<"chat" | "email" | "app" | ChannelKind>().notNull(),
    // Empty when a customer sent only a photo or a file, or took the message back.
    body: text().notNull(),
    attachments: jsonb().$type<MessageAttachment[]>().notNull().default([]),
    // The message id at Meta. Meta may send the same event twice.
    externalId: text(),
    deletedAt: timestamp({ withTimezone: true }),
    // Why WhatsApp did not deliver a team message. It says so only after it took the message.
    sendError: text(),
    // Message-ID of an e-mail that came in. Resend may post the same e-mail twice.
    emailMessageId: text(),
    // When a team reply went out by e-mail.
    emailedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.conversationId, table.createdAt),
    uniqueIndex().on(table.workspaceId, table.emailMessageId),
    uniqueIndex().on(table.workspaceId, table.externalId),
  ],
);

// Files stay at Meta: `url` is their address there. WhatsApp gives an id, and an address for 5 minutes on request.
export type MessageAttachment = {
  type: AttachmentType;
  url?: string;
  mediaId?: string;
  name?: string;
};

export type ConversationRow = typeof conversation.$inferSelect;
export type MessageRow = typeof message.$inferSelect;
