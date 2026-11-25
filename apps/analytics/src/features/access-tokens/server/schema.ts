import { pgTable } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";

// Only the SHA-256 of a token is stored. A database leak exposes no working token.
export const accessToken = pgTable("access_token", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  userId: t
    .text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: t.text().notNull(),
  tokenHash: t.text().notNull().unique(),
  lastUsedAt: t.timestamp({ withTimezone: true }),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));
