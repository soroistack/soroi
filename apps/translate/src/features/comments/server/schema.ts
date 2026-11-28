import { index, pgTable } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import { project } from "~/features/projects/server/schema";
import {
  changeSource,
  translationKey,
} from "~/features/translations/server/schema";

// Notes for translators and writers on one key. Comments do not change texts, so they have no change set.
export const keyComment = pgTable(
  "key_comment",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    projectId: t
      .uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    keyId: t
      .uuid()
      .notNull()
      .references(() => translationKey.id, { onDelete: "cascade" }),
    body: t.text().notNull(),
    source: changeSource().notNull(),
    authorId: t.text().references(() => user.id, { onDelete: "set null" }),
    tokenName: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [index().on(table.keyId, table.createdAt)],
);
