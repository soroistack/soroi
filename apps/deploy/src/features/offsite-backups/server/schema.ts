import { pgTable } from "drizzle-orm/pg-core";
import { AppPostgres } from "~/features/app-databases/server/schema";
import { App, AppServer } from "~/features/apps/server/schema";
import { AgentCommand } from "~/features/databases/server/schema";
import {
  DATA_COPY_STATUSES,
  OFFSITE_COPY_STATUSES,
} from "~/features/offsite-backups/offsite-backups";
import { Workspace } from "~/features/workspaces/server/schema";

// One locked copy of one database. Rows outlive the database: the copy stays in the bucket
// for its retention even when the app or server is gone. Dokkr's own database has no instance.
export const OffsiteCopy = pgTable("offsite_copy", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  workspaceId: t
    .uuid()
    .references(() => Workspace.id, { onDelete: "set null" }),
  instanceId: t
    .uuid()
    .references(() => AppPostgres.id, { onDelete: "set null" }),
  databaseName: t.text().notNull(),
  objectKey: t.text().notNull().unique(),
  status: t.text({ enum: OFFSITE_COPY_STATUSES }).notNull(),
  sizeBytes: t.bigint({ mode: "number" }),
  error: t.text(),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  finishedAt: t.timestamp({ withTimezone: true }),
  // Set when a failed copy was in an alert, so each failure alerts once.
  alertedAt: t.timestamp({ withTimezone: true }),
}));

// One locked copy of one app's persistent folder. Like a database copy, the row outlives the app
// and the server: the archive stays in the bucket for its retention. appSlug keeps the name.
export const OffsiteDataCopy = pgTable("offsite_data_copy", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  workspaceId: t
    .uuid()
    .references(() => Workspace.id, { onDelete: "set null" }),
  appId: t.uuid().references(() => App.id, { onDelete: "set null" }),
  appServerId: t
    .uuid()
    .references(() => AppServer.id, { onDelete: "set null" }),
  appSlug: t.text().notNull(),
  // The uploadAppData command that carries the copy. Its result settles the row.
  commandId: t
    .uuid()
    .references(() => AgentCommand.id, { onDelete: "set null" }),
  objectKey: t.text().notNull().unique(),
  status: t.text({ enum: DATA_COPY_STATUSES }).notNull(),
  // The encrypted archive. For a skipped folder: its size on disk.
  sizeBytes: t.bigint({ mode: "number" }),
  error: t.text(),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  finishedAt: t.timestamp({ withTimezone: true }),
  // Set when a failed or skipped copy was in an alert, so each one alerts once.
  alertedAt: t.timestamp({ withTimezone: true }),
}));
