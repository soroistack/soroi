import { sql } from "drizzle-orm";
import {
  check,
  integer,
  primaryKey,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { timeSchema } from "~/platform/time-schema";

// The workspace's rule for billed hours. Entries keep their real length; reports and exports bill the rule.
export const billingRule = timeSchema.table(
  "billing_rule",
  {
    workspaceId: uuid().primaryKey(),
    minMinutes: integer().notNull().default(0),
    roundMinutes: integer().notNull().default(0),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid().notNull(),
  },
  (table) => [
    check(
      "billing_rule_range",
      sql`${table.minMinutes} between 0 and 480 and ${table.roundMinutes} between 0 and 240`,
    ),
  ],
);

// The rule a person last used with "Fix times". It changes their own entries, not only the bill.
export const fixRule = timeSchema.table(
  "fix_rule",
  {
    workspaceId: uuid().notNull(),
    userId: uuid().notNull(),
    minMinutes: integer().notNull().default(0),
    roundMinutes: integer().notNull().default(0),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    check(
      "fix_rule_range",
      sql`${table.minMinutes} between 0 and 480 and ${table.roundMinutes} between 0 and 240`,
    ),
  ],
);
