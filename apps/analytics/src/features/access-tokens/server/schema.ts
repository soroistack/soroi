import { pgTable } from "drizzle-orm/pg-core";

// Only the SHA-256 of a token is stored. A database leak exposes no working token.
export const accessToken = pgTable("access_token", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  // Soroi user and workspace ids. They live in the identity database, so there is no foreign key.
  userId: t.text().notNull(),
  workspaceId: t.text().notNull(),
  name: t.text().notNull(),
  tokenHash: t.text().notNull().unique(),
  lastUsedAt: t.timestamp({ withTimezone: true }),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));
