import type { DocNode } from "~/features/documents/doc";
import type { PageSize } from "~/features/documents/page-setup";
import {
  index,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// The suite apps share one database. Docs keeps its tables in its own schema.
export const docsSchema = pgSchema("docs");

// Workspace and user ids point at Soroi Account's "auth" schema, without foreign keys.
export const document = docsSchema.table(
  "document",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    title: text().notNull().default(""),
    body: jsonb().$type<DocNode>().notNull(),
    // Plain text of `body`, for search.
    text: text().notNull().default(""),
    pageSize: text().$type<PageSize>().notNull().default("a4"),
    // Set while the document has a public read-only link.
    shareId: text().unique(),
    createdBy: uuid().notNull(),
    updatedBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId, table.updatedAt)],
);
