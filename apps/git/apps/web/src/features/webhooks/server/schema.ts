import { repos } from "~/features/repos/server/schema";
import { index, table } from "~/platform/table";

// The secret is stored in plain text, because each delivery is signed with it.
export const webhooks = table("webhooks", (t) => ({
  id: t.id(),
  repoId: t
    .integer()
    .notNull()
    .references(() => repos.id, { onDelete: "cascade" }),
  url: t.text().notNull(),
  secret: t.text().default("").notNull(),
  // Comma separated, like "push,merge_request".
  events: t.text().default("push,merge_request").notNull(),
  active: t.boolean().default(true).notNull(),
  createdAt: t
    .timestamp()
    .$defaultFn(() => new Date())
    .notNull(),
}));

export const webhookDeliveries = table(
  "webhook_deliveries",
  (t) => ({
    id: t.id(),
    webhookId: t
      .integer()
      .notNull()
      .references(() => webhooks.id, { onDelete: "cascade" }),
    event: t.text().notNull(),
    status: t.integer().default(0).notNull(),
    error: t.text().default("").notNull(),
    durationMs: t.integer().default(0).notNull(),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
  }),
  (t) => [index("webhook_deliveries_by_hook").on(t.webhookId, t.id)],
);
