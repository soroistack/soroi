-- A runner belongs to the user who registered it. scope decides which projects it builds:
-- 'all' is every project the owner can push to, including new ones; 'selected' is the list in
-- runner_projects; 'instance' is every project on the instance, which only an admin can set.
ALTER TABLE runners ADD COLUMN owner_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE runners ADD COLUMN scope TEXT NOT NULL DEFAULT 'all' CHECK (scope IN ('all', 'selected', 'instance'));

CREATE TABLE runner_projects (
  runner_id INTEGER NOT NULL REFERENCES runners(id) ON DELETE CASCADE,
  repo_id   INTEGER NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  PRIMARY KEY (runner_id, repo_id)
);

UPDATE runners SET scope = 'instance' WHERE namespace_id IS NULL;
UPDATE runners SET owner_user_id = (SELECT u.id FROM users u WHERE u.namespace_id = runners.namespace_id) WHERE namespace_id IS NOT NULL;
