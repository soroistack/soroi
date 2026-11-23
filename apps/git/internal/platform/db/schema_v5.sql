-- A runner belongs to one workspace (a user or a group namespace) and runs only its jobs.
-- A runner without a namespace is shared: it runs jobs of every workspace.
ALTER TABLE runners ADD COLUMN namespace_id INTEGER REFERENCES namespaces(id) ON DELETE CASCADE;
-- capacity is how many jobs the runner runs at once. The runner reports it when it asks for work.
ALTER TABLE runners ADD COLUMN capacity INTEGER NOT NULL DEFAULT 1;
CREATE INDEX runners_by_namespace ON runners (namespace_id);

-- Registration tokens of workspaces. The shared runners' token stays in settings.
CREATE TABLE runner_tokens (
  namespace_id INTEGER PRIMARY KEY REFERENCES namespaces(id) ON DELETE CASCADE,
  token        TEXT NOT NULL UNIQUE
);

CREATE INDEX jobs_by_runner ON jobs (runner_id, started_at);
