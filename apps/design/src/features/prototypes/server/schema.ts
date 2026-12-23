import type { ShareAccess } from "~/features/prototypes/prototypes";
import { index, primaryKey, unique } from "drizzle-orm/pg-core";
import { designSchema } from "~/platform/db-schema";

// drizzle-kit creates the schema only when a schema file exports it.
export { designSchema } from "~/platform/db-schema";

// A board: one brief, like "the bakery site", with the screens and components an agent pushed.
export const prototype = designSchema.table("prototype", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  // Soroi ids. Users and workspaces live in the "auth" schema, so these have no foreign keys.
  workspaceId: t.uuid().notNull(),
  title: t.text().notNull(),
  brief: t.text().notNull().default(""),
  // Tailwind CSS for every screen of the board: @theme tokens, @import of fonts, base styles.
  styles: t.text().notNull().default(""),
  // Goes up by one when the styles or a component change, so every screen reloads.
  componentsVersion: t.integer().notNull().default(0),
  // Goes up by one on every change to the prototype or its options, so open pages know when to reload.
  version: t.integer().notNull().default(0),
  createdBy: t.uuid().notNull(),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));

// A screen: a React module with a default export. Old rows hold a whole HTML file.
export const option = designSchema.table(
  "option",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    prototypeId: t
      .uuid()
      .notNull()
      .references(() => prototype.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    note: t.text().notNull().default(""),
    code: t.text("html").notNull(),
    // Screens of one section sit in one row of the board.
    section: t.text().notNull().default(""),
    width: t.integer().notNull().default(1440),
    // Null: as tall as the content.
    height: t.integer(),
    position: t.integer().notNull(),
    version: t.integer().notNull().default(1),
    // The person, and the agent when the change came over MCP.
    updatedBy: t.uuid().notNull(),
    updatedVia: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [index("option_prototype_idx").on(table.prototypeId)],
);

// Shared React code that screens import, like "Button" or "PriceCard".
export const component = designSchema.table(
  "component",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    prototypeId: t
      .uuid()
      .notNull()
      .references(() => prototype.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    code: t.text().notNull(),
    updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [unique().on(table.prototypeId, table.name)],
);

// A secret link. Each prototype has at most one view link and one edit link.
export const share = designSchema.table(
  "share",
  (t) => ({
    token: t.text().primaryKey(),
    prototypeId: t
      .uuid()
      .notNull()
      .references(() => prototype.id, { onDelete: "cascade" }),
    access: t.text().$type<ShareAccess>().notNull(),
    createdBy: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [unique().on(table.prototypeId, table.access)],
);

// People outside the workspace who opened a share link while signed in. Their agents reach the
// prototype over MCP with the same access. Turning a link off removes the people it brought in.
export const guest = designSchema.table(
  "guest",
  (t) => ({
    prototypeId: t
      .uuid()
      .notNull()
      .references(() => prototype.id, { onDelete: "cascade" }),
    userId: t.uuid().notNull(),
    access: t.text().$type<ShareAccess>().notNull(),
    joinedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [
    primaryKey({ columns: [table.prototypeId, table.userId] }),
    index("guest_user_idx").on(table.userId),
  ],
);
