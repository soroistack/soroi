import { pgTable } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";

export const project = pgTable("project", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  slug: t.text().notNull().unique(),
  name: t.text().notNull(),
  // The team's own design prompt. AI clients read it through MCP before they change the design.
  designRules: t.text().notNull().default(""),
  // Kata's quality rules on MCP writes. Not shown in the UI; on unless an admin turns it off in the database.
  godMode: t.boolean().notNull().default(true),
  // Goes up by one on every write, so open editors know when to reload.
  version: t.integer().notNull().default(0),
  createdById: t.text().references(() => user.id, { onDelete: "set null" }),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));
