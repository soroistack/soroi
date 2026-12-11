import {
  bigint,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const pdfSchema = pgSchema("pdf");

// One PDF of a workspace. Every member reads and changes every PDF, like Docs. Workspace and
// user ids point at Soroi Account's "auth" schema, without foreign keys.
export const pdfFile = pdfSchema.table(
  "file",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    // The file name with ".pdf", as it downloads.
    name: text().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    pageCount: integer().notNull(),
    // The object in the bucket or under PDF_DIR. A saved change gets a new key.
    blobKey: text().notNull(),
    createdBy: uuid().notNull(),
    updatedBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId, table.updatedAt)],
);
