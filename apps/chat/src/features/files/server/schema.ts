import { index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { channel } from "~/features/channels/server/schema";
import { message } from "~/features/messages/server/schema";
import { changedIn, chatSchema } from "~/platform/chat-schema";

// A file on disk under FILES_DIR. It belongs to a message once the message is sent.
export const attachment = chatSchema.table(
  "attachment",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    channelId: uuid()
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    messageId: uuid().references(() => message.id, { onDelete: "cascade" }),
    uploaderId: uuid().notNull(),
    name: text().notNull(),
    // An image type only when the bytes are a PNG, JPEG, GIF or WebP image. Else the browser's type.
    type: text().notNull(),
    size: integer().notNull(),
    width: integer(),
    height: integer(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    xid: changedIn(),
  },
  (table) => [
    index().on(table.messageId),
    index().on(table.workspaceId, table.xid),
  ],
);
