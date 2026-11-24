import { user } from "~/features/accounts/server/auth-schema";
import { table, uniqueIndex } from "~/platform/table";

// Connected GitHub and GitLab accounts. The token reads the account's repositories for import and
// mirroring. It is never sent back to the browser, and only to the account's own host.
export const integrations = table(
  "integrations",
  (t) => ({
    id: t.id(),
    userId: t
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: t.text({ enum: ["github", "gitlab"] }).notNull(),
    baseUrl: t.text().notNull(),
    login: t.text().notNull(),
    token: t.text().notNull(),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
  }),
  (t) => [
    uniqueIndex("integrations_user_provider_base").on(
      t.userId,
      t.provider,
      t.baseUrl,
    ),
  ],
);
