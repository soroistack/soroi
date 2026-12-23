import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { splitSchema } from "~/features/groups/server/schema";
import { changedIn } from "~/platform/xid8";

// A group, person or entry that is gone for good. Delete triggers write it, so apps drop their copy.
// People and entries of a deleted group get none: the group's row covers them.
export const removed = splitSchema.table(
  "removed",
  {
    kind: text().$type<"group" | "person" | "entry">().notNull(),
    id: uuid().notNull(),
    // The group the row was in. For a group, its own id.
    groupId: uuid().notNull(),
    xid: changedIn(),
  },
  (table) => [
    primaryKey({ columns: [table.kind, table.id] }),
    index().on(table.groupId),
  ],
);

// Every write an app pushed, with its result. A write sent again gets the stored result and changes nothing.
export const pushed = splitSchema.table(
  "pushed",
  {
    userId: uuid().notNull(),
    clientId: text().notNull(),
    id: uuid().notNull(),
    result: jsonb().notNull(),
    createdAt: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.clientId, table.id] }),
    index().on(table.createdAt),
  ],
);
