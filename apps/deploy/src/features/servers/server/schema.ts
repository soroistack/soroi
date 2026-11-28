import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import { CloudResource } from "~/features/cloud-resources/server/schema";
import { OperationPlan } from "~/features/operations/server/schema";
import {
  STOCK_WAIT_OPERATIONS,
  STOCK_WAIT_STATUSES,
} from "~/features/servers/stock-wait";
import { Workspace } from "~/features/workspaces/server/schema";

// A server launch or resize that waits until its server type is in stock in its location.
// The person who queued it approved it then. The stock queue job runs it as that person.
export const ServerStockWait = pgTable(
  "server_stock_wait",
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
    operation: t.text({ enum: STOCK_WAIT_OPERATIONS }).notNull(),
    // The operation input, exactly as the job plans it.
    input: t.jsonb().$type<unknown>().notNull(),
    serverType: t.text().notNull(),
    location: t.text().notNull(),
    // The server name.
    label: t.text().notNull(),
    status: t.text({ enum: STOCK_WAIT_STATUSES }).notNull(),
    // The resized server, or the launched one when it is done.
    serverId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    // The last plan the job ran.
    planId: t
      .uuid()
      .references(() => OperationPlan.id, { onDelete: "set null" }),
    // A resize starts the server again only when it was running before.
    startAfterResize: t.boolean().notNull().default(false),
    error: t.text(),
    // When the current status began. The job gives up on steps that take too long.
    stepStartedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    finishedAt: t.timestamp({ withTimezone: true }),
    // When the list first showed the finished wait. It leaves the list a day later.
    seenAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    index("server_stock_wait_workspace_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
    index("server_stock_wait_status_idx").on(table.status),
  ],
);

// Hetzner reports only the stock right now. Dokkr keeps when each type was last in stock.
export const ServerTypeStock = pgTable(
  "server_type_stock",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    serverType: t.text().notNull(),
    location: t.text().notNull(),
    available: t.boolean().notNull(),
    lastAvailableAt: t.timestamp({ withTimezone: true }),
    // Start of the most recent in-stock spell, to tell how long it lasted.
    lastAvailableSince: t.timestamp({ withTimezone: true }),
    firstCheckedAt: t.timestamp({ withTimezone: true }).notNull(),
    checkedAt: t.timestamp({ withTimezone: true }).notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("server_type_stock_type_location_idx").on(
      table.serverType,
      table.location,
    ),
  ],
);

// One row per in-stock spell of a type in a location. Kept 30 days.
export const ServerTypeStockSpell = pgTable(
  "server_type_stock_spell",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    serverType: t.text().notNull(),
    location: t.text().notNull(),
    startedAt: t.timestamp({ withTimezone: true }).notNull(),
    // Null while the type is still in stock.
    endedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    index("server_type_stock_spell_type_location_idx").on(
      table.serverType,
      table.location,
      table.startedAt,
    ),
    uniqueIndex("server_type_stock_spell_open_idx")
      .on(table.serverType, table.location)
      .where(sql`${table.endedAt} is null`),
  ],
);
