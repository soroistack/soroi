import { pgTable } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";

// Personal tokens for MCP clients. A token acts as its owner in every project. Only the SHA-256 hash is stored.
export const apiToken = pgTable("api_token", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  userId: t
    .text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: t.text().notNull(),
  tokenHash: t.text().notNull().unique(),
  // The first characters of the token, so people can tell tokens apart.
  prefix: t.text().notNull(),
  canWrite: t.boolean().notNull().default(true),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: t.timestamp({ withTimezone: true }),
  revokedAt: t.timestamp({ withTimezone: true }),
}));
