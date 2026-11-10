import type {
  StorageBoxSnapshot,
  StorageBoxSubaccount,
} from "~/providers/hetzner/resources/storage-boxes";
import { index, pgTable } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import { CloudResource } from "~/features/cloud-resources/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";

// A generated Storage Box or sub-account password, waiting for its one reveal.
// Only the user whose plan made it can reveal it. The row is deleted on reveal.
export const StorageBoxSecret = pgTable(
  "storage_box_secret",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    userId: t
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    resourceId: t
      .uuid()
      .notNull()
      .references(() => CloudResource.id, { onDelete: "cascade" }),
    // Null for the Storage Box's main account.
    subaccountId: t.text(),
    username: t.text(),
    encryptedPassword: t.text().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [index("storage_box_secret_resource_idx").on(table.resourceId)],
);

// Mirror of a Storage Box's sub-accounts and snapshots. Dokkr rewrites it after every change.
export const StorageBoxContents = pgTable("storage_box_contents", (t) => ({
  resourceId: t
    .uuid()
    .primaryKey()
    .references(() => CloudResource.id, { onDelete: "cascade" }),
  workspaceId: t
    .uuid()
    .notNull()
    .references(() => Workspace.id, { onDelete: "cascade" }),
  subaccounts: t.jsonb().$type<StorageBoxSubaccount[]>().notNull().default([]),
  snapshots: t.jsonb().$type<StorageBoxSnapshot[]>().notNull().default([]),
  syncedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
}));
