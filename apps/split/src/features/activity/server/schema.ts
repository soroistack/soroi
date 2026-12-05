import { sql } from "drizzle-orm";
import { index, jsonb, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { group, splitSchema } from "~/features/groups/server/schema";
import { changedIn } from "~/platform/xid8";

// Every change in a group, for the activity log. Rows are written with the change, in the same transaction.
export const activity = splitSchema.table(
  "activity",
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid()
      .notNull()
      .references(() => group.id, { onDelete: "cascade" }),
    workspaceId: uuid().notNull(),
    actorId: uuid().notNull(),
    // The agent's client name when the change came over MCP, like "Claude Code".
    via: text(),
    kind: text().notNull(),
    // No foreign key: the entry can be gone while its history stays.
    entryId: uuid(),
    // What happened, without the actor: 'added "Dinner" (€118.40)'.
    text: text().notNull(),
    // What an edit changed, one line each: 'amount €100.00 → €118.40'.
    changes: jsonb().$type<string[]>().notNull().default([]),
    // clock_timestamp keeps the order of several rows written in one transaction.
    createdAt: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
    xid: changedIn(),
  },
  (table) => [
    index().on(table.workspaceId, table.createdAt),
    index().on(table.groupId, table.createdAt),
  ],
);
