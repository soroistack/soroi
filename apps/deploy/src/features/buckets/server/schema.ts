import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { App } from "~/features/apps/server/schema";
import { BUCKET_LOCATIONS } from "~/features/buckets/buckets";
import { Workspace } from "~/features/workspaces/server/schema";

// Buckets a workspace made in app storage. The S3 keys open every bucket in the project,
// so this table, not the S3 listing, decides which workspace owns a bucket.
export const Bucket = pgTable(
  "bucket",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    // Bucket names are unique across all of Object Storage.
    name: t.text().notNull(),
    location: t.text({ enum: BUCKET_LOCATIONS }).notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("bucket_name_idx").on(table.name),
    index("bucket_workspace_idx").on(table.workspaceId),
  ],
);

// One bucket per app, because the env names would clash. Many apps may share a bucket.
export const AppBucket = pgTable(
  "app_bucket",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    appId: t
      .uuid()
      .notNull()
      .references(() => App.id, { onDelete: "cascade" }),
    // bucket.delete refuses while an app uses the bucket. Cascade only follows a workspace delete.
    bucketId: t
      .uuid()
      .notNull()
      .references(() => Bucket.id, { onDelete: "cascade" }),
    // Null: the whole bucket.
    prefix: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("app_bucket_app_idx").on(table.appId),
    index("app_bucket_bucket_idx").on(table.bucketId),
  ],
);
