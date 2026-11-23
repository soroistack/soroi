-- Instance-wide key/value settings, like the runner registration token.
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE runners (
  id           INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,
  labels       TEXT NOT NULL DEFAULT '',
  executor     TEXT NOT NULL DEFAULT '',
  version      TEXT NOT NULL DEFAULT '',
  token_hash   TEXT NOT NULL UNIQUE,
  last_seen_at INTEGER,
  created_at   INTEGER NOT NULL
);

CREATE TABLE pipelines (
  id              INTEGER PRIMARY KEY,
  repo_id         INTEGER NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  ref             TEXT NOT NULL,
  sha             TEXT NOT NULL,
  state           TEXT NOT NULL CHECK (state IN ('pending', 'running', 'success', 'failed', 'canceled')),
  trigger_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  error           TEXT NOT NULL DEFAULT '',
  created_at      INTEGER NOT NULL,
  started_at      INTEGER,
  finished_at     INTEGER
);
CREATE INDEX pipelines_by_repo ON pipelines (repo_id, id);

-- The log lives in a file under data/logs. log_size is its length, so readers can follow it.
CREATE TABLE jobs (
  id              INTEGER PRIMARY KEY,
  pipeline_id     INTEGER NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
  repo_id         INTEGER NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  stage           TEXT NOT NULL,
  stage_index     INTEGER NOT NULL,
  image           TEXT NOT NULL DEFAULT '',
  script          TEXT NOT NULL,
  variables       TEXT NOT NULL DEFAULT '{}',
  state           TEXT NOT NULL CHECK (state IN ('created', 'pending', 'running', 'success', 'failed', 'canceled', 'skipped')),
  runner_id       INTEGER REFERENCES runners(id) ON DELETE SET NULL,
  token_hash      TEXT UNIQUE,
  timeout_seconds INTEGER NOT NULL DEFAULT 3600,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  exit_code       INTEGER,
  log_size        INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  started_at      INTEGER,
  finished_at     INTEGER,
  last_log_at     INTEGER
);
CREATE INDEX jobs_by_pipeline ON jobs (pipeline_id);
CREATE INDEX jobs_pending ON jobs (state, id);
