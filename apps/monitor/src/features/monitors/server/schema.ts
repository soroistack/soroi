import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  date,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { statusSchema } from "~/platform/status-schema";

export const monitor = statusSchema.table(
  "monitor",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    url: text().notNull(),
    intervalSeconds: integer().notNull().default(180),
    // Null: any 2xx answer is up.
    expectedStatus: integer(),
    // The body must contain this text, else the check fails.
    keyword: text(),
    // A slower answer makes the monitor degraded.
    slowMs: integer().notNull().default(2000),
    paused: boolean().notNull().default(false),
    // A CheckState from features/monitors/states.ts. "unknown" until the first check.
    state: text().notNull().default("unknown"),
    stateSince: timestamp({ withTimezone: true }).notNull().defaultNow(),
    failStreak: integer().notNull().default(0),
    lastError: text(),
    lastCheckedAt: timestamp({ withTimezone: true }),
    nextCheckAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.workspaceId),
    index("monitor_due")
      .on(table.nextCheckAt)
      .where(sql`not ${table.paused}`),
  ],
);

// One row per check. The checker deletes rows older than 30 days; monitor_day keeps the history.
export const check = statusSchema.table(
  "check",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    monitorId: uuid()
      .notNull()
      .references(() => monitor.id, { onDelete: "cascade" }),
    checkedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // "up", "slow" or "fail".
    result: text().notNull(),
    // The monitor's state after this check, or "maintenance".
    state: text().notNull(),
    statusCode: integer(),
    responseMs: integer(),
    error: text(),
  },
  (table) => [index().on(table.monitorId, table.checkedAt)],
);

// Check counts per monitor and UTC day, for uptime and the 90-day bar.
export const monitorDay = statusSchema.table(
  "monitor_day",
  {
    monitorId: uuid()
      .notNull()
      .references(() => monitor.id, { onDelete: "cascade" }),
    day: date({ mode: "string" }).notNull(),
    checks: integer().notNull().default(0),
    down: integer().notNull().default(0),
    degraded: integer().notNull().default(0),
    maintenance: integer().notNull().default(0),
    responseMsTotal: bigint({ mode: "number" }).notNull().default(0),
    responses: integer().notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.monitorId, table.day] })],
);

// Exported so drizzle-kit creates the schema.
export { statusSchema };
