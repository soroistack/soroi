import { designSchema } from "~/platform/db-schema";

// drizzle-kit creates the schema only when a schema file exports it.
export { designSchema } from "~/platform/db-schema";

export const project = designSchema.table("project", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  slug: t.text().notNull().unique(),
  name: t.text().notNull(),
  // The team's own design prompt. AI clients read it through MCP before they change the design.
  designRules: t.text().notNull().default(""),
  // Kata's quality rules on MCP writes. Not shown in the UI; on unless an admin turns it off in the database.
  godMode: t.boolean().notNull().default(true),
  // Goes up by one on every write, so open editors know when to reload.
  version: t.integer().notNull().default(0),
  // Soroi ids. Users and workspaces live in the "auth" schema, so these have no foreign keys.
  workspaceId: t.uuid().notNull(),
  createdById: t.uuid(),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));
