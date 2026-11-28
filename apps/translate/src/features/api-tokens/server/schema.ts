import { pgTable } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import { project } from "~/features/projects/server/schema";

// Project tokens for the translate CLI, CI and MCP. Only the SHA-256 hash is stored.
export const apiToken = pgTable("api_token", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  projectId: t
    .uuid()
    .notNull()
    .references(() => project.id, { onDelete: "cascade" }),
  name: t.text().notNull(),
  tokenHash: t.text().notNull().unique(),
  // The first characters of the token, so people can tell tokens apart.
  prefix: t.text().notNull(),
  canWrite: t.boolean().notNull().default(true),
  createdById: t
    .text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: t.timestamp({ withTimezone: true }),
  revokedAt: t.timestamp({ withTimezone: true }),
}));
