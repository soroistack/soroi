import { user } from "~/features/accounts/server/auth-schema";
import { repos } from "~/features/repos/server/schema";
import { index, primaryKey, table, unique } from "~/platform/table";

// headSha and baseSha keep the diff of a merged or closed merge request after its branch is gone.
export const mergeRequests = table(
  "merge_requests",
  (t) => ({
    id: t.id(),
    repoId: t
      .integer()
      .notNull()
      .references(() => repos.id, { onDelete: "cascade" }),
    number: t.integer().notNull(),
    authorId: t.text().references(() => user.id, { onDelete: "set null" }),
    title: t.text().notNull(),
    description: t.text().default("").notNull(),
    sourceBranch: t.text().notNull(),
    targetBranch: t.text().notNull(),
    state: t
      .text({ enum: ["open", "merged", "closed"] })
      .default("open")
      .notNull(),
    headSha: t.text().default("").notNull(),
    baseSha: t.text().default("").notNull(),
    mergeSha: t.text().default("").notNull(),
    mergedBy: t.text().references(() => user.id, { onDelete: "set null" }),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
    closedAt: t.timestamp(),
  }),
  (t) => [
    unique("merge_requests_repo_number").on(t.repoId, t.number),
    index("merge_requests_by_state").on(t.repoId, t.state),
  ],
);

// A comment with a path is a line comment. side says which line number column the line belongs to.
export const mrComments = table(
  "mr_comments",
  (t) => ({
    id: t.id(),
    mrId: t
      .integer()
      .notNull()
      .references(() => mergeRequests.id, { onDelete: "cascade" }),
    authorId: t.text().references(() => user.id, { onDelete: "set null" }),
    body: t.text().notNull(),
    path: t.text().default("").notNull(),
    side: t
      .text({ enum: ["", "old", "new"] })
      .default("")
      .notNull(),
    line: t.integer().default(0).notNull(),
    commitSha: t.text().default("").notNull(),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
  }),
  (t) => [index("mr_comments_by_mr").on(t.mrId)],
);

export const mrApprovals = table(
  "mr_approvals",
  (t) => ({
    mrId: t
      .integer()
      .notNull()
      .references(() => mergeRequests.id, { onDelete: "cascade" }),
    userId: t
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    headSha: t.text().notNull(),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
  }),
  (t) => [primaryKey({ columns: [t.mrId, t.userId] })],
);
