import { designSchema } from "~/platform/db-schema";
// Personal tokens for MCP clients. A token acts as its owner in every project of its workspace.
// Only the SHA-256 hash is stored.
export const apiToken = designSchema.table("api_token", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  // Soroi ids. They live in the "auth" schema, so there are no foreign keys.
  userId: t.uuid().notNull(),
  workspaceId: t.uuid().notNull(),
  name: t.text().notNull(),
  tokenHash: t.text().notNull().unique(),
  // The first characters of the token, so people can tell tokens apart.
  prefix: t.text().notNull(),
  canWrite: t.boolean().notNull().default(true),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: t.timestamp({ withTimezone: true }),
  revokedAt: t.timestamp({ withTimezone: true }),
}));
