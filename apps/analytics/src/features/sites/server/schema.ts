import { pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";

export const site = pgTable(
  "site",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    ownerId: t
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    domain: t.text().notNull(),
    tag: t.text().notNull().default(""),
    createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  }),
  (table) => [uniqueIndex().on(table.ownerId, table.domain)],
);
