import { index, primaryKey, unique } from "drizzle-orm/pg-core";
import { project } from "~/features/projects/server/schema";
import { translateSchema } from "~/platform/db-schema";

export const translationKey = translateSchema.table(
  "translation_key",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    projectId: t
      .uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    key: t.text().notNull(),
    // Context for translators: where the text shows and how long it may be.
    description: t.text().notNull().default(""),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [unique().on(table.projectId, table.key)],
);

// One cell of main. `value` is what `translate pull` writes. Branches keep their texts in `branch_text`.
export const translation = translateSchema.table(
  "translation",
  (t) => ({
    keyId: t
      .uuid()
      .notNull()
      .references(() => translationKey.id, { onDelete: "cascade" }),
    locale: t.text().notNull(),
    value: t.text(),
    updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedById: t.uuid(),
    // When this text was last written or checked against the key's other languages.
    syncedAt: t.timestamp({ withTimezone: true }),
    // When an existing live text was replaced. Other languages saved earlier may now say something else.
    contentChangedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [primaryKey({ columns: [table.keyId, table.locale] })],
);

export const changeSource = translateSchema.enum("change_source", [
  "web",
  "cli",
  "mcp",
  "overlay",
]);

// Every write is one change set with a message, so the history says why texts changed.
export const changeSet = translateSchema.table(
  "change_set",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    projectId: t
      .uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    number: t.integer().notNull(),
    message: t.text().notNull(),
    source: changeSource().notNull(),
    authorId: t.uuid(),
    // The API token that made the change, for CLI and MCP writes. Kept as a name so it survives revoking.
    tokenName: t.text(),
    // The branch the change was made on. Null for main. A name, so it survives deleting the branch.
    branch: t.text(),
    // Set on the main change set that merged this branch.
    mergedBranch: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [
    unique().on(table.projectId, table.number),
    index().on(table.projectId, table.createdAt),
  ],
);

export const revisionKind = translateSchema.enum("revision_kind", [
  "value",
  // Drafts came before branches. Old history still has them.
  "draft",
  "draft_published",
  "key_created",
  "key_deleted",
  "description",
  // A person checked that this text still matches a newer text in another language.
  "confirmed",
  // A branch dropped its change and shows main's text again.
  "reverted",
]);

// One changed cell or key. `keyName` stays readable after the key is deleted.
export const revision = translateSchema.table(
  "revision",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    // Insert order. Revisions of one change set share a timestamp.
    seq: t.bigserial({ mode: "number" }).notNull(),
    changeSetId: t
      .uuid()
      .notNull()
      .references(() => changeSet.id, { onDelete: "cascade" }),
    projectId: t
      .uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    keyId: t
      .uuid()
      .references(() => translationKey.id, { onDelete: "set null" }),
    keyName: t.text().notNull(),
    locale: t.text(),
    kind: revisionKind().notNull(),
    before: t.text(),
    after: t.text(),
    // Only on old draft revisions.
    draftGroup: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [
    index().on(table.changeSetId),
    index().on(table.projectId, table.keyName),
  ],
);
