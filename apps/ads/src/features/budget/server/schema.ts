import { integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { adsSchema } from "~/platform/ads-schema";

// The workspace's month budget per platform, in cents of `currency`.
// Soroi only shows and warns. Billing and real limits stay on each platform.
export const monthBudget = adsSchema.table("month_budget", {
  workspaceId: uuid().primaryKey(),
  currency: text().notNull().default("EUR"),
  google: integer().notNull().default(0),
  meta: integer().notNull().default(0),
  // What the workspace calls a result in the singular, e.g. "booking" or "lead".
  resultName: text().notNull().default("result"),
  updatedBy: uuid(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
