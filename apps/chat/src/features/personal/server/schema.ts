import {
  index,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { channel } from "~/features/channels/server/schema";
import { chatSchema } from "~/platform/chat-schema";

const moment = () => timestamp({ withTimezone: true });

// "I want to chat with this e-mail address." Saved for any address, so the sender never learns
// whether it has an account. The person with that confirmed address sees it.
export const personalRequest = chatSchema.table(
  "personal_request",
  {
    id: uuid().primaryKey().defaultRandom(),
    fromUserId: uuid().notNull(),
    email: text().notNull(),
    createdAt: moment().notNull().defaultNow(),
    acceptedAt: moment(),
    // The chat it opened.
    channelId: uuid().references(() => channel.id, { onDelete: "cascade" }),
    // The sender is not told. Asking again does not bring a declined request back.
    declinedAt: moment(),
    withdrawnAt: moment(),
  },
  (table) => [
    uniqueIndex().on(table.fromUserId, table.email),
    index().on(table.email),
  ],
);

// A person's own invite link. A new one replaces it.
export const personalLink = chatSchema.table("personal_link", {
  userId: uuid().primaryKey(),
  code: text().notNull().unique(),
  expiresAt: moment().notNull(),
});

// An invite to a group. The person is not in the group until they accept.
export const personalInvite = chatSchema.table(
  "personal_invite",
  {
    channelId: uuid()
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    invitedBy: uuid().notNull(),
    createdAt: moment().notNull().defaultNow(),
    declinedAt: moment(),
  },
  (table) => [
    primaryKey({ columns: [table.channelId, table.userId] }),
    index().on(table.userId),
  ],
);

export const personalBlock = chatSchema.table(
  "personal_block",
  {
    userId: uuid().notNull(),
    blockedId: uuid().notNull(),
    createdAt: moment().notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.blockedId] })],
);
