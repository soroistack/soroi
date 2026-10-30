import { pgTable } from "drizzle-orm/pg-core";

// The last run of each background job, for the superadmin health view. One row per job name.
export const BackgroundJobRun = pgTable("background_job_run", (t) => ({
  name: t.text().primaryKey(),
  lastStartedAt: t.timestamp({ withTimezone: true }).notNull(),
  lastFinishedAt: t.timestamp({ withTimezone: true }).notNull(),
  lastDurationMs: t.integer().notNull(),
  lastOk: t.boolean().notNull(),
  lastSucceededAt: t.timestamp({ withTimezone: true }),
  lastFailedAt: t.timestamp({ withTimezone: true }),
}));
