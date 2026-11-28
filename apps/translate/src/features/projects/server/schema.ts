import { primaryKey } from "drizzle-orm/pg-core";
import { translateSchema } from "~/platform/db-schema";

export const project = translateSchema.table("project", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  slug: t.text().notNull().unique(),
  name: t.text().notNull(),
  // The language people write first. The sheet shows it as the first column.
  sourceLocale: t.text().notNull(),
  // Counts change sets, so each one gets a short number like #42.
  changeCount: t.integer().notNull().default(0),
  // Soroi ids. Users and workspaces live in the "auth" schema, so these have no foreign keys.
  workspaceId: t.uuid().notNull(),
  createdById: t.uuid(),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));

export const projectLocale = translateSchema.table(
  "project_locale",
  (t) => ({
    projectId: t
      .uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    code: t.text().notNull(),
    name: t.text().notNull(),
    position: t.integer().notNull(),
  }),
  (table) => [primaryKey({ columns: [table.projectId, table.code] })],
);

// drizzle-kit creates the schema only when a schema file exports it.
export { translateSchema } from "~/platform/db-schema";
