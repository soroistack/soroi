-- Connected GitHub and GitLab accounts. The token reads the account's repositories for import and
-- mirroring. It is never sent back to the browser.
CREATE TABLE integrations (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider   TEXT NOT NULL CHECK (provider IN ('github', 'gitlab')),
  base_url   TEXT NOT NULL,
  login      TEXT NOT NULL,
  token      TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, provider, base_url)
);
