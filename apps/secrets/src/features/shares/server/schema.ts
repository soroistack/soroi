import { integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { secretsSchema } from "~/platform/pg-schema";

// A link for someone outside the vault. The browser encrypts the item with a new key, which only
// the link's #fragment holds, so the server and the database alone cannot open a share.
export const share = secretsSchema.table("share", {
  id: text().primaryKey(),
  // Null for a link from a personal vault.
  workspaceId: uuid(),
  projectId: uuid().notNull(),
  // No foreign key: the link lives on until it expires, even if the item goes.
  itemId: uuid().notNull(),
  createdBy: uuid().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  viewsLeft: integer().notNull(),
  // An x1. box. Cleared when the last view is used.
  sealed: text(),
});
