import {
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { chatSchema } from "~/platform/chat-schema";

// A workspace's own emoji. The image lives at FILES_DIR like an attachment, under the emoji id.
export const emoji = chatSchema.table(
  "emoji",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    // Typed as :name: in messages and reactions.
    name: text().notNull(),
    // PNG, GIF or WebP, from the bytes.
    type: text().notNull(),
    size: integer().notNull(),
    creatorId: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex().on(table.workspaceId, table.name)],
);
