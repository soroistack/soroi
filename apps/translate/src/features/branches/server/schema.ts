import { primaryKey, unique } from "drizzle-orm/pg-core";
import { project } from "~/features/projects/server/schema";
import { translateSchema } from "~/platform/db-schema";

// A named line of work, like a git branch. Its texts stay off main until someone merges it.
export const branch = translateSchema.table(
  "branch",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    projectId: t
      .uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    // The branch it was made from. Null is main.
    parentName: t.text(),
    // The project's last change number when the branch was made. The tree draws the fork there.
    forkChangeNumber: t.integer().notNull().default(0),
    createdById: t.uuid(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
    // Set once merged into main. A merged branch takes no more writes.
    mergedAt: t.timestamp({ withTimezone: true }),
    mergedById: t.uuid(),
    mergeChangeNumber: t.integer(),
  }),
  (table) => [unique().on(table.projectId, table.name)],
);

// Keys added on the branch. Main gets them on merge.
export const branchKey = translateSchema.table(
  "branch_key",
  (t) => ({
    branchId: t
      .uuid()
      .notNull()
      .references(() => branch.id, { onDelete: "cascade" }),
    key: t.text().notNull(),
    description: t.text().notNull().default(""),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [primaryKey({ columns: [table.branchId, table.key] })],
);

// A text the branch changed. By key name, because the key may exist only on the branch.
export const branchText = translateSchema.table(
  "branch_text",
  (t) => ({
    branchId: t
      .uuid()
      .notNull()
      .references(() => branch.id, { onDelete: "cascade" }),
    key: t.text().notNull(),
    locale: t.text().notNull(),
    value: t.text(),
    // Main's text when the branch first changed this one. A merge into main compares it with main's text now.
    baseValue: t.text(),
    // The parent's text when the branch forked off or first changed this one. A merge into the parent uses it.
    forkValue: t.text(),
    updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedById: t.uuid(),
  }),
  (table) => [
    primaryKey({ columns: [table.branchId, table.key, table.locale] }),
  ],
);
