import { sql } from "drizzle-orm";
import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { meetSchema } from "~/platform/meet-schema";

// Exported, so drizzle-kit creates the schema in the first migration.
export { meetSchema };

export const meeting = meetSchema.table(
  "meeting",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    createdBy: uuid().notNull(),
    // The public part of the link: meet.<domain>/<code>.
    code: text().notNull().unique(),
    title: text().notNull().default(""),
    // Null for a meeting started at once. A planned meeting has both.
    startsAt: timestamp({ withTimezone: true }),
    endsAt: timestamp({ withTimezone: true }),
    lastJoinedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("meeting_workspace_idx").on(
      table.workspaceId,
      sql`coalesce(${table.lastJoinedAt}, ${table.createdAt}) desc`,
    ),
    index("meeting_workspace_starts_idx").on(table.workspaceId, table.startsAt),
  ],
);
