import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { App, AppServer } from "~/features/apps/server/schema";
import { CloudResource } from "~/features/cloud-resources/server/schema";
import {
  PATCH_KINDS,
  PATCH_MODES,
  PATCH_STATUSES,
} from "~/features/patching/patching";
import { Workspace } from "~/features/workspaces/server/schema";

// One patch on one server or app: an unattended-upgrades run, a rebuild for a runtime patch, a
// confirmed Postgres update or restart. The vulnerabilities page and Home read it.
export const PatchEvent = pgTable(
  "patch_event",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    // Dedupes: "os:<appServerId>:<run time>", "runtime:<deploymentId>", "postgres:<planId>", "reboot:<planId>".
    key: t.text().notNull().unique(),
    kind: t.text({ enum: PATCH_KINDS }).notNull(),
    mode: t.text({ enum: PATCH_MODES }).notNull(),
    status: t.text({ enum: PATCH_STATUSES }).notNull(),
    appServerId: t
      .uuid()
      .references(() => AppServer.id, { onDelete: "cascade" }),
    serverResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    appId: t.uuid().references(() => App.id, { onDelete: "cascade" }),
    deploymentId: t.uuid(),
    // "node@22.21.1" or "17.7". Null for OS runs.
    target: t.text(),
    // Plain words for the activity list, e.g. "Node.js 22.12.0 → 22.21.1".
    summary: t.text().notNull(),
    packages: t
      .jsonb()
      .$type<{ name: string; from: string | null; to: string }[]>()
      .notNull()
      .default([]),
    // When it was applied, or when it started while it runs.
    at: t.timestamp({ withTimezone: true }).notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    index("patch_event_workspace_idx").on(table.workspaceId, table.at),
    index("patch_event_app_idx").on(table.appId),
  ],
);

// The newest patch of each release line, from endoflife.date. The hourly patch check refreshes it.
export const ReleaseLine = pgTable(
  "release_line",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    // endoflife.date product, e.g. "nodejs", "postgresql".
    product: t.text().notNull(),
    // "22", "8.3", "17".
    name: t.text().notNull(),
    latest: t.text(),
    latestDate: t.text(),
    eol: t.boolean().notNull(),
    checkedAt: t.timestamp({ withTimezone: true }).notNull(),
  }),
  (table) => [
    uniqueIndex("release_line_product_idx").on(table.product, table.name),
  ],
);
