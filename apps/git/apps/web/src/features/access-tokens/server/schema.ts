import { user } from "~/features/accounts/server/auth-schema";
import { table } from "~/platform/table";

// Only the SHA-256 of a token is stored. A database leak exposes no working token.
export const accessTokens = table("access_tokens", (t) => ({
  id: t.id(),
  userId: t
    .text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: t.text().notNull(),
  tokenHash: t.text().notNull().unique(),
  lastUsedAt: t.timestamp(),
  createdAt: t
    .timestamp()
    .$defaultFn(() => new Date())
    .notNull(),
}));
