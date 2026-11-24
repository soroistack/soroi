import { user } from "~/features/accounts/server/auth-schema";
import { repos } from "~/features/repos/server/schema";
import { index, primaryKey, table } from "~/platform/table";

// A runner belongs to the user who registered it. scope decides which projects it builds: "all" is every
// project the owner can push to, new ones included; "selected" is the list in runner_projects; "instance"
// is every project on the instance, which only an admin can set.
export const runners = table("runners", (t) => ({
  id: t.id(),
  name: t.text().notNull(),
  // Comma separated.
  labels: t.text().default("").notNull(),
  executor: t.text().default("").notNull(),
  version: t.text().default("").notNull(),
  tokenHash: t.text().notNull().unique(),
  // How many jobs the runner runs at once. It reports this when it asks for work.
  capacity: t.integer().default(1).notNull(),
  ownerUserId: t.text().references(() => user.id, { onDelete: "cascade" }),
  scope: t
    .text({ enum: ["all", "selected", "instance"] })
    .default("all")
    .notNull(),
  lastSeenAt: t.timestamp(),
  createdAt: t
    .timestamp()
    .$defaultFn(() => new Date())
    .notNull(),
}));

// Each user's registration token for new runners. Stored in plain text, because Settings shows it.
export const runnerTokens = table("runner_tokens", (t) => ({
  userId: t
    .text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  token: t.text().notNull().unique(),
}));

export const runnerProjects = table(
  "runner_projects",
  (t) => ({
    runnerId: t
      .integer()
      .notNull()
      .references(() => runners.id, { onDelete: "cascade" }),
    repoId: t
      .integer()
      .notNull()
      .references(() => repos.id, { onDelete: "cascade" }),
  }),
  (t) => [primaryKey({ columns: [t.runnerId, t.repoId] })],
);

export const pipelines = table(
  "pipelines",
  (t) => ({
    id: t.id(),
    repoId: t
      .integer()
      .notNull()
      .references(() => repos.id, { onDelete: "cascade" }),
    ref: t.text().notNull(),
    sha: t.text().notNull(),
    state: t
      .text({ enum: ["pending", "running", "success", "failed", "canceled"] })
      .notNull(),
    triggerUserId: t.text().references(() => user.id, { onDelete: "set null" }),
    // Why a broken pipeline file made no jobs.
    error: t.text().default("").notNull(),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
    startedAt: t.timestamp(),
    finishedAt: t.timestamp(),
  }),
  (t) => [index("pipelines_by_repo").on(t.repoId, t.id)],
);

// The log lives in a file under <data>/logs. logSize is its length, so readers can follow it.
export const jobs = table(
  "jobs",
  (t) => ({
    id: t.id(),
    pipelineId: t
      .integer()
      .notNull()
      .references(() => pipelines.id, { onDelete: "cascade" }),
    repoId: t
      .integer()
      .notNull()
      .references(() => repos.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    stage: t.text().notNull(),
    stageIndex: t.integer().notNull(),
    image: t.text().default("").notNull(),
    // JSON list of script lines.
    script: t.text().notNull(),
    // JSON object of variables.
    variables: t.text().default("{}").notNull(),
    state: t
      .text({
        enum: [
          "created",
          "pending",
          "running",
          "success",
          "failed",
          "canceled",
          "skipped",
        ],
      })
      .notNull(),
    runnerId: t
      .integer()
      .references(() => runners.id, { onDelete: "set null" }),
    // Set while the job runs. Clearing it ends the job token.
    tokenHash: t.text().unique(),
    timeoutSeconds: t.integer().default(3600).notNull(),
    cancelRequested: t.boolean().default(false).notNull(),
    exitCode: t.integer(),
    logSize: t.integer().default(0).notNull(),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
    startedAt: t.timestamp(),
    finishedAt: t.timestamp(),
    lastLogAt: t.timestamp(),
  }),
  (t) => [
    index("jobs_by_pipeline").on(t.pipelineId),
    index("jobs_pending").on(t.state, t.id),
    index("jobs_by_runner").on(t.runnerId, t.startedAt),
  ],
);
