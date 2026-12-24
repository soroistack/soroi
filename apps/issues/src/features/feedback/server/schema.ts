import { jsonb, text, uuid } from "drizzle-orm/pg-core";
import { feedbackKinds } from "~/features/feedback/feedback";
import { issue } from "~/features/issues/server/schema";
import { team } from "~/features/workspaces/server/schema";
import { issuesSchema } from "~/platform/db-schema";

// What a user of an app wrote, next to the issue it made. People outside the workspace write it,
// so it stays apart from the description and shows as plain text.
export const issueFeedback = issuesSchema.table("issue_feedback", {
  issueId: uuid()
    .primaryKey()
    .references(() => issue.id, { onDelete: "cascade" }),
  kind: text({ enum: feedbackKinds }).notNull(),
  message: text().notNull(),
  email: text(),
  // The name of the project key when the feedback came in.
  source: text().notNull(),
  release: text(),
  environment: text(),
  tags: jsonb().$type<Record<string, string>>().notNull().default({}),
  // The app's last error event in Soroi Monitor. Monitor may not have it.
  lastEventId: text(),
});

// The team that gets a project's feedback. No row: the first team. A row without a team: feedback is off.
// project_id points at keys.project_keys(id), which Soroi Account owns.
export const feedbackTeam = issuesSchema.table("feedback_team", {
  projectId: uuid().primaryKey(),
  workspaceId: uuid().notNull(),
  teamId: uuid().references(() => team.id, { onDelete: "cascade" }),
});
