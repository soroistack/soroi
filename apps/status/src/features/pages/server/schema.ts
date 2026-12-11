import {
  boolean,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { monitor } from "~/features/monitors/server/schema";
import { statusSchema } from "~/platform/status-schema";

export const page = statusSchema.table(
  "page",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    title: text().notNull(),
    // The public URL is /<slug>. Unique over all workspaces.
    slug: text().notNull(),
    published: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId), uniqueIndex().on(table.slug)],
);

export const pageMonitor = statusSchema.table(
  "page_monitor",
  {
    pageId: uuid()
      .notNull()
      .references(() => page.id, { onDelete: "cascade" }),
    monitorId: uuid()
      .notNull()
      .references(() => monitor.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    // The name on the public page. Null: the monitor's name.
    label: text(),
  },
  (table) => [
    primaryKey({ columns: [table.pageId, table.monitorId] }),
    index().on(table.monitorId),
  ],
);
