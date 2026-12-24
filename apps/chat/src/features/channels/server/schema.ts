import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { changedIn, chatSchema } from "~/platform/chat-schema";

// A group is a personal chat of several people. A workspace has none.
export const CHANNEL_KINDS = ["channel", "direct", "group"] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];

export const channel = chatSchema.table(
  "channel",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    kind: text({ enum: CHANNEL_KINDS }).notNull(),
    // Null for direct messages.
    name: text(),
    topic: text().notNull().default(""),
    // The sorted user ids of a direct conversation, joined with ":". Null for channels.
    directKey: text(),
    // The workspace's first channel. Everyone is in it and nobody can leave it.
    isDefault: boolean().notNull().default(false),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    archivedAt: timestamp({ withTimezone: true }),
    lastMessageAt: timestamp({ withTimezone: true }),
    xid: changedIn(),
  },
  (table) => [
    uniqueIndex()
      .on(table.workspaceId, table.name)
      .where(sql`${table.kind} = 'channel'`),
    uniqueIndex()
      .on(table.workspaceId, table.directKey)
      .where(sql`${table.kind} = 'direct'`),
    uniqueIndex("channel_one_default")
      .on(table.workspaceId)
      .where(sql`${table.isDefault}`),
    index().on(table.workspaceId, table.xid),
    // Everyone in a workspace may read its channels, so the personal space can never hold one.
    check(
      "channel_kind_fits_space",
      sql`case when ${table.workspaceId} = ${sql.raw(`'${PERSONAL_SPACE}'`)} then ${table.kind} in ('direct', 'group') else ${table.kind} in ('channel', 'direct') end`,
    ),
  ],
);

export const channelMember = chatSchema.table(
  "channel_member",
  {
    channelId: uuid()
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // The newest message seq the person has seen in the channel, replies included.
    lastReadSeq: bigint({ mode: "number" }).notNull().default(0),
    xid: changedIn(),
  },
  (table) => [
    primaryKey({ columns: [table.channelId, table.userId] }),
    index().on(table.userId),
  ],
);
