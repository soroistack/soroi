-- A mirror repo fetches from mirror_url on a timer and refuses pushes. An empty mirror_url means a normal repo.
ALTER TABLE repos ADD COLUMN mirror_url TEXT NOT NULL DEFAULT '';
ALTER TABLE repos ADD COLUMN mirror_token TEXT NOT NULL DEFAULT '';
ALTER TABLE repos ADD COLUMN mirror_synced_at INTEGER;
ALTER TABLE repos ADD COLUMN mirror_error TEXT NOT NULL DEFAULT '';
ALTER TABLE repos ADD COLUMN next_mr_number INTEGER NOT NULL DEFAULT 1;

-- head_sha and base_sha keep the diff of a merged or closed MR after its branch is gone.
CREATE TABLE merge_requests (
  id            INTEGER PRIMARY KEY,
  repo_id       INTEGER NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  number        INTEGER NOT NULL,
  author_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  source_branch TEXT NOT NULL,
  target_branch TEXT NOT NULL,
  state         TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'merged', 'closed')),
  head_sha      TEXT NOT NULL DEFAULT '',
  base_sha      TEXT NOT NULL DEFAULT '',
  merge_sha     TEXT NOT NULL DEFAULT '',
  merged_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  closed_at     INTEGER,
  UNIQUE (repo_id, number)
);
CREATE INDEX merge_requests_by_state ON merge_requests (repo_id, state);

-- A comment with a path is a line comment. side is 'old' or 'new' and says which line number column it belongs to.
CREATE TABLE mr_comments (
  id         INTEGER PRIMARY KEY,
  mr_id      INTEGER NOT NULL REFERENCES merge_requests(id) ON DELETE CASCADE,
  author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  body       TEXT NOT NULL,
  path       TEXT NOT NULL DEFAULT '',
  side       TEXT NOT NULL DEFAULT '' CHECK (side IN ('', 'old', 'new')),
  line       INTEGER NOT NULL DEFAULT 0,
  commit_sha TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX mr_comments_by_mr ON mr_comments (mr_id);

CREATE TABLE mr_approvals (
  mr_id      INTEGER NOT NULL REFERENCES merge_requests(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  head_sha   TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (mr_id, user_id)
);

-- One row per CI job (context) and commit. A new report for the same context replaces the old one.
CREATE TABLE commit_statuses (
  id          INTEGER PRIMARY KEY,
  repo_id     INTEGER NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  sha         TEXT NOT NULL,
  context     TEXT NOT NULL,
  state       TEXT NOT NULL CHECK (state IN ('pending', 'success', 'failure', 'error')),
  description TEXT NOT NULL DEFAULT '',
  target_url  TEXT NOT NULL DEFAULT '',
  creator_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  UNIQUE (repo_id, sha, context)
);

-- The secret is stored in plain text, because each delivery is signed with it.
CREATE TABLE webhooks (
  id         INTEGER PRIMARY KEY,
  repo_id    INTEGER NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  url        TEXT NOT NULL,
  secret     TEXT NOT NULL DEFAULT '',
  events     TEXT NOT NULL DEFAULT 'push,merge_request',
  active     INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE webhook_deliveries (
  id          INTEGER PRIMARY KEY,
  webhook_id  INTEGER NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
  event       TEXT NOT NULL,
  status      INTEGER NOT NULL DEFAULT 0,
  error       TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
CREATE INDEX webhook_deliveries_by_hook ON webhook_deliveries (webhook_id, id);

CREATE TABLE oidc_identities (
  issuer  TEXT NOT NULL,
  subject TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (issuer, subject)
);
