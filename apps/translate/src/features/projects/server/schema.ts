import { pgTable, primaryKey } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";

export const project = pgTable("project", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  slug: t.text().notNull().unique(),
  name: t.text().notNull(),
  // The language people write first. The sheet shows it as the first column.
  sourceLocale: t.text().notNull(),
  // Counts change sets, so each one gets a short number like #42.
  changeCount: t.integer().notNull().default(0),
  createdById: t.text().references(() => user.id, { onDelete: "set null" }),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));

export const projectLocale = pgTable(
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
