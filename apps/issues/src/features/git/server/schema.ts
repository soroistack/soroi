import {
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { mrStates } from "~/features/git/git";
import { issue } from "~/features/issues/server/schema";
import { issuesSchema } from "~/platform/db-schema";

// One webhook secret per workspace. Soroi Git signs each delivery with it.
export const gitWebhook = issuesSchema.table("git_webhook", {
  workspaceId: uuid().primaryKey(),
  secret: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const issueMergeRequest = issuesSchema.table(
  "issue_merge_request",
  {
    id: uuid().primaryKey().defaultRandom(),
    issueId: uuid()
      .notNull()
      .references(() => issue.id, { onDelete: "cascade" }),
    url: text().notNull(),
    repo: text().notNull(),
    number: integer().notNull(),
    title: text().notNull(),
    state: text({ enum: mrStates }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("issue_merge_request_issue_url").on(t.issueId, t.url)],
);
