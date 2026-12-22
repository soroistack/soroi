import { text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { issue } from "~/features/issues/server/schema";
import { issuesSchema } from "~/platform/db-schema";

// One webhook secret per workspace. GitHub and Soroi Git sign each delivery with it.
export const gitWebhook = issuesSchema.table("git_webhook", {
  workspaceId: uuid().primaryKey(),
  secret: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// A commit whose subject names the issue. `branches` are the branches it was pushed to;
// a deleted branch leaves the list.
export const issueCommit = issuesSchema.table(
  "issue_commit",
  {
    id: uuid().primaryKey().defaultRandom(),
    issueId: uuid()
      .notNull()
      .references(() => issue.id, { onDelete: "cascade" }),
    repo: text().notNull(),
    sha: text().notNull(),
    subject: text().notNull(),
    url: text().notNull(),
    author: text().notNull(),
    branches: text().array().notNull().default([]),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("issue_commit_issue_sha").on(t.issueId, t.sha)],
);
