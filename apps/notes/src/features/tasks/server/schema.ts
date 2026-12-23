import { integer, timestamp, uuid } from "drizzle-orm/pg-core";
import { notesSchema } from "~/features/pages/server/schema";

// Task settings of one person. A missing row means the defaults. Soroi Calendar reads it too.
export const taskSetting = notesSchema.table("task_setting", {
  userId: uuid().primaryKey(),
  // An open task with no activity for this many days moves to the backlog. 0 never moves it.
  backlogDays: integer().notNull().default(30),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
