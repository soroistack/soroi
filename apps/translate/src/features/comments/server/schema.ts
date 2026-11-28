import { index } from "drizzle-orm/pg-core";
import { project } from "~/features/projects/server/schema";
import {
  changeSource,
  translationKey,
} from "~/features/translations/server/schema";
import { translateSchema } from "~/platform/db-schema";

// Notes for translators and writers on one key. Comments do not change texts, so they have no change set.
export const keyComment = translateSchema.table(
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
    authorId: t.uuid(),
    tokenName: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [index().on(table.keyId, table.createdAt)],
);
