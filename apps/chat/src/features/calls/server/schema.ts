import { sql } from "drizzle-orm";
import { jsonb, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { channel } from "~/features/channels/server/schema";
import { message } from "~/features/messages/server/schema";
import { chatSchema } from "~/platform/chat-schema";

// A guest who joined by the link has no user id.
export type CallPerson = { userId: string | null; name: string };

// A call on Soroi Meet. Its card is the message it belongs to.
export const call = chatSchema.table(
  "call",
  {
    messageId: uuid()
      .primaryKey()
      .references(() => message.id, { onDelete: "cascade" }),
    channelId: uuid()
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    workspaceId: uuid().notNull(),
    startedBy: uuid().notNull(),
    // The call in Meet and the code of its link.
    meetId: uuid().notNull(),
    code: text().notNull(),
    title: text().notNull().default(""),
    // Who is in the call now, and every member who was in it.
    people: jsonb().$type<CallPerson[]>().notNull().default([]),
    joined: uuid()
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // The first and the last time someone was in the call.
    startedAt: timestamp({ withTimezone: true }),
    seenAt: timestamp({ withTimezone: true }),
    endedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    // One running call per channel, also when two people press the button at the same time.
    uniqueIndex("call_one_open")
      .on(table.channelId)
      .where(sql`${table.endedAt} is null`),
  ],
);
