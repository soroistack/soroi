import { index, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { notesSchema, page } from "~/features/pages/server/schema";

// A person outside the page's workspace who may read and edit the page.
// An invite by e-mail waits with `email` set. Signing in with that verified e-mail sets `userId`.
export const pageAccess = notesSchema.table(
  "page_access",
  {
    id: uuid().primaryKey().defaultRandom(),
    pageId: uuid()
      .notNull()
      .references(() => page.id, { onDelete: "cascade" }),
    userId: uuid(),
    email: text(),
    invitedBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.pageId, table.userId),
    unique().on(table.pageId, table.email),
    index().on(table.userId),
    index().on(table.email),
  ],
);
