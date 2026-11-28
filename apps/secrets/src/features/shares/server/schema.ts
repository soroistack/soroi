import { integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { secret } from "~/features/secrets/server/schema";

// A link for someone outside the project. The key is in the link's #fragment and is never stored,
// so the database alone cannot open a share.
export const share = pgTable("share", {
  id: text().primaryKey(),
  workspaceId: uuid().notNull(),
  projectId: uuid().notNull(),
  secretId: uuid().references(() => secret.id, { onDelete: "set null" }),
  label: text().notNull(),
  createdBy: uuid().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  viewsLeft: integer().notNull(),
  // Cleared when the last view is used.
  sealed: text(),
});
