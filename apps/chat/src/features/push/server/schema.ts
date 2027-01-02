import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { chatSchema } from "~/platform/chat-schema";

// A phone that gets push notices for one person in one workspace. One row per Expo push token.
export const pushDevice = chatSchema.table(
  "push_device",
  {
    token: text().primaryKey(),
    workspaceId: uuid().notNull(),
    userId: uuid().notNull(),
    // The phone's API token (its public id). When it is revoked or expires, notices stop too.
    apiTokenId: text().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId, table.userId)],
);
