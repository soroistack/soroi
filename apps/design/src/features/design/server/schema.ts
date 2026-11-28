import type { NodeProps, NodeType } from "~/features/design/design";
import { index, unique } from "drizzle-orm/pg-core";
import { project } from "~/features/projects/server/schema";
import { designSchema } from "~/platform/db-schema";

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
    type: t.text().$type<NodeType>().notNull(),
    name: t.text().notNull(),
    x: t.doublePrecision().notNull(),
    y: t.doublePrecision().notNull(),
    width: t.doublePrecision().notNull(),
    height: t.doublePrecision().notNull(),
    props: t.jsonb().$type<NodeProps>().notNull().default({}),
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
