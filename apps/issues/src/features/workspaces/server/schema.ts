import {
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { stateKinds, toneNames } from "~/features/workspaces/workspaces";
import { issuesSchema } from "~/platform/db-schema";

// Exported so drizzle-kit sees the schema and creates it in the first migration.
export { issuesSchema };

// workspace_id points at auth.workspaces(id), which Soroi Account owns. There is no foreign key,
// so the rows of a deleted workspace stay until a cleanup removes them.

export const stateKind = issuesSchema.enum("state_kind", stateKinds);
export const tone = issuesSchema.enum("tone", toneNames);

export const team = issuesSchema.table(
  "team",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    key: text().notNull(),
    name: text().notNull(),
    nextNumber: integer().notNull().default(1),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("team_workspace_key").on(t.workspaceId, t.key)],
);

export const workflowState = issuesSchema.table(
  "workflow_state",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    kind: stateKind().notNull(),
    tone: tone().notNull(),
    position: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("workflow_state_workspace").on(t.workspaceId)],
);

export const label = issuesSchema.table(
  "label",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    tone: tone().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("label_workspace_name").on(t.workspaceId, t.name)],
);
