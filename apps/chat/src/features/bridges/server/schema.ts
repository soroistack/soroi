import {
  bigserial,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { BRIDGE_SERVICES } from "~/features/bridges/bridge-services";
import { channel } from "~/features/channels/server/schema";
import { chatSchema } from "~/platform/chat-schema";

// A workspace's own bot in one service. Admins make it there and give Chat its keys.
export const bridgeBot = chatSchema.table(
  "bridge_bot",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    service: text({ enum: BRIDGE_SERVICES }).notNull(),
    // Telegram: @username. Discord: the bot's name. Slack: the team's name. Null until the keys work.
    name: text(),
    // Telegram: the bot id. Discord: the application id. Slack: "app id:team id".
    externalId: text(),
    // The bot's own user id in Slack.
    userId: text(),
    // Tokens and keys as sealed JSON (secrets.ts).
    secrets: text(),
    // Why the bot does not work, like a wrong token. Null when it does.
    lastError: text(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex().on(table.workspaceId, table.service),
    uniqueIndex().on(table.service, table.externalId),
  ],
);

// One Chat channel linked to one outside channel or group.
export const bridge = chatSchema.table(
  "bridge",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    channelId: uuid()
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    botId: uuid()
      .notNull()
      .references(() => bridgeBot.id, { onDelete: "cascade" }),
    // The outside channel or group.
    externalId: text().notNull(),
    name: text().notNull(),
    // Discord only: the channel webhook that posts as the sender, as sealed JSON.
    secrets: text(),
    lastError: text(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex().on(table.channelId, table.botId),
    uniqueIndex().on(table.botId, table.externalId),
  ],
);

// A one-time code that links the Telegram group it is sent in.
export const bridgeCode = chatSchema.table("bridge_code", {
  code: text().primaryKey(),
  botId: uuid()
    .notNull()
    .references(() => bridgeBot.id, { onDelete: "cascade" }),
  channelId: uuid()
    .notNull()
    .references(() => channel.id, { onDelete: "cascade" }),
  createdBy: uuid().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});

/** A file of an outside message. `ref` is what the service needs to fetch it. */
export type OutsideFile = { name: string; type: string; ref: string };

// Which outside message is which Chat message. A long Chat message can be several outside ones.
export const bridgeMessage = chatSchema.table(
  "bridge_message",
  {
    id: uuid().primaryKey().defaultRandom(),
    bridgeId: uuid()
      .notNull()
      .references(() => bridge.id, { onDelete: "cascade" }),
    messageId: uuid().notNull(),
    // Where the message was written. Only that side edits and deletes it.
    origin: text({ enum: ["chat", "outside"] }).notNull(),
    part: integer().notNull().default(0),
    externalId: text().notNull(),
    // The outside thread the message is in.
    threadId: text(),
    files: jsonb().$type<OutsideFile[]>().notNull().default([]),
    // The newest outside edit taken over, so an old edit that comes again changes nothing.
    editedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    // The same event sent twice makes one message.
    uniqueIndex().on(table.bridgeId, table.externalId),
    uniqueIndex().on(table.bridgeId, table.messageId, table.part),
    index().on(table.messageId),
  ],
);

// Chat messages to bring up to date outside, in order. Done rows are deleted.
export const bridgeJob = chatSchema.table(
  "bridge_job",
  {
    seq: bigserial({ mode: "number" }).primaryKey(),
    bridgeId: uuid()
      .notNull()
      .references(() => bridge.id, { onDelete: "cascade" }),
    messageId: uuid().notNull(),
    attempts: integer().notNull().default(0),
    nextAttemptAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.bridgeId, table.seq)],
);
