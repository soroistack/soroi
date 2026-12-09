import { pgTable, uniqueIndex } from "drizzle-orm/pg-core";

export const site = pgTable(
  "site",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    // The Soroi workspace that owns the site. It lives in the identity database, so there is no foreign key.
    ownerId: t.text().notNull(),
    name: t.text().notNull(),
    domain: t.text().notNull(),
    tag: t.text().notNull().default(""),
    // The Soroi project key (keys.project_keys in the identity database) whose views land here
    // when the SDK names no site. The first view with a new key links or makes the site.
    soroiKeyId: t.uuid().unique(),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [uniqueIndex().on(table.ownerId, table.domain)],
);
