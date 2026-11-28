import {
  index,
  pgEnum,
  pgTable,
  primaryKey,
  unique,
} from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import { project } from "~/features/projects/server/schema";

export const translationKey = pgTable(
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

// One cell of the sheet. `value` is what `translate pull` writes. `draftValue` waits for "Publish drafts".
export const translation = pgTable(
  "translation",
  (t) => ({
    keyId: t
      .uuid()
      .notNull()
      .references(() => translationKey.id, { onDelete: "cascade" }),
    locale: t.text().notNull(),
    value: t.text(),
    draftValue: t.text(),
    draftGroup: t.text(),
    updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedById: t.text().references(() => user.id, { onDelete: "set null" }),
    // When this text was last written or checked against the key's other languages.
    syncedAt: t.timestamp({ withTimezone: true }),
    // When an existing live text was replaced. Other languages saved earlier may now say something else.
    contentChangedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [primaryKey({ columns: [table.keyId, table.locale] })],
);

export const changeSource = pgEnum("change_source", [
  "web",
  "cli",
  "mcp",
  "overlay",
]);

// Every write is one change set with a message, so the history says why texts changed.
export const changeSet = pgTable(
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
    authorId: t.text().references(() => user.id, { onDelete: "set null" }),
    // The API token that made the change, for CLI and MCP writes. Kept as a name so it survives revoking.
    tokenName: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [
    unique().on(table.projectId, table.number),
    index().on(table.projectId, table.createdAt),
  ],
);

export const revisionKind = pgEnum("revision_kind", [
  "value",
  "draft",
  "draft_published",
  "key_created",
  "key_deleted",
  "description",
  // A person checked that this text still matches a newer text in another language.
  "confirmed",
]);

// One changed cell or key. `keyName` stays readable after the key is deleted.
export const revision = pgTable(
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
    draftGroup: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [
    index().on(table.changeSetId),
    index().on(table.projectId, table.keyName),
  ],
);
