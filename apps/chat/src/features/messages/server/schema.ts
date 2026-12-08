import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  index,
  integer,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { channel } from "~/features/channels/server/schema";
import { changedIn, chatSchema } from "~/platform/chat-schema";

export const message = chatSchema.table(
  "message",
  {
    // The sender's app may make the id, so a resent message is stored once.
    id: uuid().primaryKey().defaultRandom(),
    // One sequence for all channels. Unread state compares it with channel_member.last_read_seq.
    seq: bigserial({ mode: "number" }).notNull().unique(),
    workspaceId: uuid().notNull(),
    channelId: uuid()
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    // The thread's first message. Null for a message in the channel itself.
    parentId: uuid(),
    authorId: uuid().notNull(),
    // Plain text. A mention is stored as <@user-id>, so a renamed person shows the new name.
    body: text().notNull(),
    mentions: uuid()
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    // Who gets a notice: the people mentioned, the other side of a direct message and
    // the people already in the thread. Never the author.
    notify: uuid()
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    replyCount: integer().notNull().default(0),
    lastReplySeq: bigint({ mode: "number" }),
    lastReplyAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp({ withTimezone: true }),
    deletedAt: timestamp({ withTimezone: true }),
    // The MCP client that wrote it for the person, like "Claude Code".
    via: text(),
    // Set for a post from an incoming webhook. authorId is then the webhook's id.
    botName: text(),
    botIconUrl: text(),
    xid: changedIn(),
  },
  (table) => [
    index().on(table.channelId, table.seq),
    index().on(table.parentId, table.seq),
    index().using("gin", table.notify),
    index().on(table.workspaceId, table.xid),
  ],
);
