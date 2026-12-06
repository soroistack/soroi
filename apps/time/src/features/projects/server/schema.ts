import { sql } from "drizzle-orm";
import {
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { timeSchema } from "~/platform/time-schema";

export const client = timeSchema.table(
  "client",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    // The price of one hour in euro cents. Null: the client gets no prices in exports.
    hourlyRate: integer(),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("client_name_unique")
      .on(table.workspaceId, sql`lower(${table.name})`)
      .where(sql`${table.archivedAt} is null`),
  ],
);

export const project = timeSchema.table(
  "project",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    // A project without a client is internal work.
    clientId: uuid().references(() => client.id, { onDelete: "set null" }),
    name: text().notNull(),
    // A colour id from features/projects/project-colors.ts.
    color: text().notNull(),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.workspaceId),
    uniqueIndex("project_name_unique")
      .on(table.workspaceId, sql`lower(${table.name})`)
      .where(sql`${table.archivedAt} is null`),
  ],
);

// drizzle-kit creates the schema only when a schema file exports it.
export { timeSchema };
