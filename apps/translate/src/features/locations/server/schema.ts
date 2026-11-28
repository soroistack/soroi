import { index, pgTable, unique } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import { project } from "~/features/projects/server/schema";
import { translationKey } from "~/features/translations/server/schema";

// A page where a key's text shows. The in-page editor records them, people add steps for pages behind a login or a flow.
export const keyLocation = pgTable(
  "key_location",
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
    url: t.text().notNull(),
    title: t.text().notNull().default(""),
    steps: t.text().notNull().default(""),
    // Null for a place a person added by hand that the editor has not seen yet.
    seenAt: t.timestamp({ withTimezone: true }),
    seenById: t.text().references(() => user.id, { onDelete: "set null" }),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [unique().on(table.keyId, table.url), index().on(table.projectId)],
);
