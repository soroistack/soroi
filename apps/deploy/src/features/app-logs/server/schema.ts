import { index, pgTable } from "drizzle-orm/pg-core";
import { LOG_LEVELS } from "~/features/app-logs/app-logs";
import { APP_LOG_STREAMS } from "~/features/apps/host-protocol";
import { App, Deployment } from "~/features/apps/server/schema";

// One row per agent batch. A retried batch hits the primary key and stores nothing again.
export const AppLogBatch = pgTable(
  "app_log_batch",
  (t) => ({
    id: t.uuid().primaryKey(),
    appId: t
      .uuid()
      .notNull()
      .references(() => App.id, { onDelete: "cascade" }),
    receivedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [index("app_log_batch_received_idx").on(table.receivedAt)],
);

// What an app's containers printed. The key is a bigint identity instead of a uuid: it orders
// lines with the same timestamp, pages and live tails resume after it, and the index stays small.
export const AppLogLine = pgTable(
  "app_log_line",
  (t) => ({
    id: t.bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    appId: t
      .uuid()
      .notNull()
      .references(() => App.id, { onDelete: "cascade" }),
    deploymentId: t
      .uuid()
      .references(() => Deployment.id, { onDelete: "set null" }),
    // Docker's timestamp of the line, cut to microseconds.
    at: t.timestamp({ withTimezone: true }).notNull(),
    stream: t.text({ enum: APP_LOG_STREAMS }).notNull(),
    level: t.text({ enum: LOG_LEVELS }),
    text: t.text().notNull(),
  }),
  (table) => [
    index("app_log_line_app_idx").on(table.appId, table.id),
    index("app_log_line_at_idx").on(table.at),
  ],
);
