import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import { timeSchema } from "~/platform/time-schema";

// The time zone the person's browser last reported. MCP calls and exports use it for days and weeks.
export const person = timeSchema.table("person", {
  userId: uuid().primaryKey(),
  timeZone: text().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
