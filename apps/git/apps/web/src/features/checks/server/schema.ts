import { user } from "~/features/accounts/server/auth-schema";
import { repos } from "~/features/repos/server/schema";
import { table, unique } from "~/platform/table";

// One row per CI job (context) and commit. A new report for the same context replaces the old one.
export const commitStatuses = table(
  "commit_statuses",
  (t) => ({
    id: t.id(),
    repoId: t
      .integer()
      .notNull()
      .references(() => repos.id, { onDelete: "cascade" }),
    sha: t.text().notNull(),
    context: t.text().notNull(),
    state: t
      .text({ enum: ["pending", "success", "failure", "error"] })
      .notNull(),
    description: t.text().default("").notNull(),
    targetUrl: t.text().default("").notNull(),
    // Null for results of PlainGit's own pipelines.
    creatorId: t.text().references(() => user.id, { onDelete: "set null" }),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
  }),
  (t) => [
    unique("commit_statuses_repo_sha_context").on(t.repoId, t.sha, t.context),
  ],
);
