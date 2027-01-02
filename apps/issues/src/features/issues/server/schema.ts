import {
  doublePrecision,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { importSources } from "~/features/import/imported-issue";
import { eventKinds } from "~/features/issues/activity";
import {
  label,
  team,
  workflowState,
} from "~/features/workspaces/server/schema";
import { issuesSchema } from "~/platform/db-schema";

// User ids point at auth.users(id), which the auth package owns. See workspaces/server/schema.ts.

export const issue = issuesSchema.table(
  "issue",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    teamId: uuid()
      .notNull()
      .references(() => team.id, { onDelete: "cascade" }),
    number: integer().notNull(),
    title: text().notNull(),
    description: text().notNull().default(""),
    stateId: uuid()
      .notNull()
      .references(() => workflowState.id),
    priority: integer().notNull().default(0),
    assigneeId: uuid(),
    creatorId: uuid().notNull(),
    sortOrder: doublePrecision().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp({ withTimezone: true }),
    // Where an imported issue comes from: "linear" or "jira" and its id there. A second import finds it by these.
    importSource: text({ enum: importSources }),
    importId: text(),
    importedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex("issue_team_number").on(t.teamId, t.number),
    uniqueIndex("issue_import").on(t.workspaceId, t.importSource, t.importId),
    index("issue_workspace_state").on(t.workspaceId, t.stateId),
  ],
);

export const issueLabel = issuesSchema.table(
  "issue_label",
  {
    issueId: uuid()
      .notNull()
      .references(() => issue.id, { onDelete: "cascade" }),
    labelId: uuid()
      .notNull()
      .references(() => label.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.issueId, t.labelId] })],
);

export const comment = issuesSchema.table(
  "comment",
  {
    id: uuid().primaryKey().defaultRandom(),
    issueId: uuid()
      .notNull()
      .references(() => issue.id, { onDelete: "cascade" }),
    authorId: uuid().notNull(),
    body: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("comment_issue").on(t.issueId)],
);

// One change to an issue field, for its activity. Kinds and values: features/issues/activity.ts.
export const issueEvent = issuesSchema.table(
  "issue_event",
  {
    id: uuid().primaryKey().defaultRandom(),
    issueId: uuid()
      .notNull()
      .references(() => issue.id, { onDelete: "cascade" }),
    actorId: uuid().notNull(),
    kind: text({ enum: eventKinds }).notNull(),
    from: text(),
    to: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("issue_event_issue").on(t.issueId, t.createdAt)],
);
