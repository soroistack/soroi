import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { timeSchema } from "~/platform/time-schema";

// A phone that gets push notices for new question messages. One row per Expo push token.
export const pushDevice = timeSchema.table(
  "push_device",
  {
    token: text().primaryKey(),
    workspaceId: uuid().notNull(),
    userId: uuid().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId, table.userId)],
);
