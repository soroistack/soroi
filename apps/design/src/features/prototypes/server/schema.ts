import type { ShareAccess } from "~/features/prototypes/prototypes";
import { index, primaryKey, unique } from "drizzle-orm/pg-core";
import { designSchema } from "~/platform/db-schema";

// drizzle-kit creates the schema only when a schema file exports it.
export { designSchema } from "~/platform/db-schema";

// One brief, like "a new hero for the bakery site", with the HTML options an agent made for it.
export const prototype = designSchema.table("prototype", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  // Soroi ids. Users and workspaces live in the "auth" schema, so these have no foreign keys.
  workspaceId: t.uuid().notNull(),
  title: t.text().notNull(),
  brief: t.text().notNull().default(""),
  // Goes up by one on every change to the prototype or its options, so open pages know when to reload.
  version: t.integer().notNull().default(0),
  createdBy: t.uuid().notNull(),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));

// One complete HTML file.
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
    html: t.text().notNull(),
    position: t.integer().notNull(),
    // Saves send the version they started from, so a tweak cannot overwrite an agent's newer HTML.
    version: t.integer().notNull().default(1),
    // The person, and the agent when the change came over MCP.
    updatedBy: t.uuid().notNull(),
    updatedVia: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [index("option_prototype_idx").on(table.prototypeId)],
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
