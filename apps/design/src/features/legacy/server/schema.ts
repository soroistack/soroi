import { customType, index, unique } from "drizzle-orm/pg-core";
// Tables of the old frame editor (before 0002). Nothing reads them any more. They stay so the
// old data survives until the owner decides to drop it; removing this file makes the next
// `pnpm db:generate` drop them.
import { designSchema } from "~/platform/db-schema";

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

export const page = designSchema.table("page", (t) => ({
  id: t.uuid().primaryKey(),
  projectId: t
    .uuid()
    .notNull()
    .references(() => project.id, { onDelete: "cascade" }),
  name: t.text().notNull(),
  position: t.integer().notNull(),
}));

// One row per layer. Ids come from the client, so the editor can draw a node before the save returns.
export const node = designSchema.table(
  "node",
  (t) => ({
    id: t.text().primaryKey(),
    projectId: t
      .uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    pageId: t
      .uuid()
      .notNull()
      .references(() => page.id, { onDelete: "cascade" }),
    parentId: t.text(),
    position: t.doublePrecision().notNull(),
    type: t.text().$type<string>().notNull(),
    name: t.text().notNull(),
    x: t.doublePrecision().notNull(),
    y: t.doublePrecision().notNull(),
    width: t.doublePrecision().notNull(),
    height: t.doublePrecision().notNull(),
    props: t.jsonb().$type<unknown>().notNull().default({}),
    updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [index("node_project_idx").on(table.projectId)],
);

export const designToken = designSchema.table(
  "design_token",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    projectId: t
      .uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    kind: t.text().$type<"color" | "text">().notNull(),
    name: t.text().notNull(),
    value: t.jsonb().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [unique().on(table.projectId, table.kind, table.name)],
);

// One row per save. Shows who changed the design, and why when the change came through MCP.
export const designChange = designSchema.table(
  "design_change",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    projectId: t
      .uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    version: t.integer().notNull(),
    source: t.text().$type<"editor" | "mcp" | "seed">().notNull(),
    actor: t.text().notNull(),
    message: t.text(),
    opCount: t.integer().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [index("design_change_project_idx").on(table.projectId)],
);

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// Uploaded images.
export const asset = designSchema.table("asset", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  projectId: t
    .uuid()
    .notNull()
    .references(() => project.id, { onDelete: "cascade" }),
  contentType: t.text().notNull(),
  bytes: bytea().notNull(),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));
