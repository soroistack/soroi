import { project } from "~/features/projects/server/schema";
import { translateSchema } from "~/platform/db-schema";

// Project tokens for the translate CLI, CI and MCP. Only the SHA-256 hash is stored.
export const apiToken = translateSchema.table("api_token", (t) => ({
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
  createdById: t.uuid().notNull(),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: t.timestamp({ withTimezone: true }),
  revokedAt: t.timestamp({ withTimezone: true }),
}));
