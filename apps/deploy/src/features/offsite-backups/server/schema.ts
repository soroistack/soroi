import { pgTable } from "drizzle-orm/pg-core";
import { AppPostgres } from "~/features/app-databases/server/schema";
import { OFFSITE_COPY_STATUSES } from "~/features/offsite-backups/offsite-backups";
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
}));
