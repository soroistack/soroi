import type { Align, Fill, NumberFormat } from "~/features/workbooks/format";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// The suite apps share one database. Sheets keeps its tables in its own schema.
export const sheetsSchema = pgSchema("sheets");

// Workspace and user ids point at Soroi Account's "auth" schema, without foreign keys.
export const workbook = sheetsSchema.table(
  "workbook",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    title: text().notNull(),
    // Set while the sheet has a public read-only link.
    shareId: text().unique(),
    createdBy: uuid().notNull(),
    updatedBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId, table.updatedAt)],
);

export const tab = sheetsSchema.table(
  "tab",
  {
    id: uuid().primaryKey().defaultRandom(),
    workbookId: uuid()
      .notNull()
      .references(() => workbook.id, { onDelete: "cascade" }),
    name: text().notNull(),
    position: integer().notNull(),
    // Column index to width in pixels. Missing columns have the default width.
    colWidths: jsonb().$type<Record<string, number>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workbookId, table.position)],
);

// Only cells with text or a format have a row. Rows and columns are 0-based.
export const cell = sheetsSchema.table(
  "cell",
  {
    tabId: uuid()
      .notNull()
      .references(() => tab.id, { onDelete: "cascade" }),
    row: integer().notNull(),
    col: integer().notNull(),
    // What the person typed: a value, or a formula that starts with "=".
    input: text().notNull(),
    bold: boolean().notNull().default(false),
    italic: boolean().notNull().default(false),
    align: text().$type<Align>(),
    numberFormat: text().$type<NumberFormat>(),
    fill: text().$type<Fill>(),
    updatedBy: uuid().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tabId, table.row, table.col] })],
);
