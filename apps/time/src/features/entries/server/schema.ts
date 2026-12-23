import { sql } from "drizzle-orm";
import {
  check,
  index,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { project } from "~/features/projects/server/schema";
import { timeSchema } from "~/platform/time-schema";

// One block of work by one person. A running timer is an entry without an end.
export const entry = timeSchema.table(
  "entry",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    userId: uuid().notNull(),
    projectId: uuid().references(() => project.id, { onDelete: "restrict" }),
    description: text().notNull().default(""),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    endedAt: timestamp({ withTimezone: true }),
    // An admin said a flagged entry is right. Any change clears it.
    checkedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid().notNull(),
  },
  (table) => [
    index().on(table.workspaceId, table.userId, table.startedAt),
    index().on(table.workspaceId, table.startedAt),
    // One running timer per person and workspace.
    uniqueIndex("entry_one_running")
      .on(table.workspaceId, table.userId)
      .where(sql`${table.endedAt} is null`),
    check(
      "entry_ends_after_start",
      sql`${table.endedAt} is null or ${table.endedAt} >= ${table.startedAt}`,
    ),
  ],
);

export type EntrySnapshot = {
  projectId: string | null;
  description: string;
  startedAt: string;
  endedAt: string | null;
};

// Who changed which entry and how. Rows stay after the entry is deleted.
export const entryChange = timeSchema.table(
  "entry_change",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    entryId: uuid().notNull(),
    // The person the entry belongs to.
    ownerId: uuid().notNull(),
    actorId: uuid().notNull(),
    kind: text({ enum: ["created", "updated", "deleted"] }).notNull(),
    before: jsonb().$type<EntrySnapshot>(),
    after: jsonb().$type<EntrySnapshot>(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.entryId, table.at),
    index().on(table.workspaceId, table.ownerId, table.at),
  ],
);
