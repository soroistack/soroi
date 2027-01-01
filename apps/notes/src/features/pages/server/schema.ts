import type { DocNode } from "~/features/pages/doc";
import type { PagePlan } from "~/features/pages/plan";
import {
  index,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// The suite apps share one database. Notes keeps its tables in its own schema.
export const notesSchema = pgSchema("notes");

// Workspace and user ids point at Soroi Account's "auth" schema, without foreign keys.
export const page = notesSchema.table(
  "page",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    title: text().notNull().default(""),
    doc: jsonb().$type<DocNode>().notNull(),
    // Plain text of `doc`, for search.
    text: text().notNull().default(""),
    // A date and a task state. Soroi Calendar reads it, so keep the JSON shape in step with it.
    plan: jsonb().$type<PagePlan>(),
    // Set while the page has a public read-only link.
    shareId: text().unique(),
    // The page's id in the export it came from. A second import finds the page by it.
    importId: text(),
    importedAt: timestamp({ withTimezone: true }),
    createdBy: uuid().notNull(),
    updatedBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.workspaceId, table.updatedAt),
    uniqueIndex().on(table.workspaceId, table.importId),
  ],
);

// One row per page link in a page's doc. Rebuilt on every save, read for backlinks.
export const pageLink = notesSchema.table(
  "page_link",
  {
    fromId: uuid()
      .notNull()
      .references(() => page.id, { onDelete: "cascade" }),
    toId: uuid()
      .notNull()
      .references(() => page.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.fromId, table.toId] }),
    index().on(table.toId),
  ],
);
