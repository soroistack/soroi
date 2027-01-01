# AGENTS.md

Rules the code does not show. The stack and structure follow Dokkr (`~/Code/dokkr/AGENTS.md`).

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. Ask before every commit.

## Structure

- Feature folders: `src/features/<name>/{components,server}`, shared code in `<name>.ts`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes.
- `src/features/sync/sync-format.ts` is bundled into the CLI. Keep it free of imports.

## Data rules

- Every text change on main goes through `applyChanges` (`features/translations/server/apply-changes.ts`); a branch merge calls it too. Every change on a branch goes through `applyBranchChanges` (`features/branches/server/apply-branch-changes.ts`). Never write `translation`, `translation_key`, `branch_key` or `branch_text` rows anywhere else: the history depends on it.
- Places (`key_location`) do not change texts, so they have no change set. The `key_comment` table is left from the removed comments feature: nothing reads or writes it.
- The in-page editor records places only for URLs on its grant's own origin.
- A text may be stale when another language's text was replaced after it (`translation.synced_at` < the other's `content_changed_at`). `findStaleLocales` and the SQL in `queries.ts` must agree, and `overlay/sync-state.ts` mirrors them. Filling an empty text, or updating a stale one, sets no `content_changed_at`.
- A change set's message is optional everywhere. Without one, `applyChanges` and `applyBranchChanges` write `defaultMessage(edits)`, e.g. "Changed nav.cart", so the log still reads.
- The app is the source of truth. `translate push` adds new keys and fills empty texts only. It overwrites texts only with `--overwrite`.
- Branch texts never reach `translate pull` unless it runs with `--branch`. A branch stores only what it changed (`branch_text`) and the keys it added (`branch_key`). Reads lay it over main. A branch made from another branch starts with a copy of its rows and records `parent_name`.
- `branch_text.base_value` is main's text when the branch first changed the cell; `fork_value` is the parent's text at the fork. A merge into main uses `base_value`, a merge into the parent or a sibling uses `fork_value`. A merge is a conflict when the target's text differs from both the base and the source's text, or the target no longer has the key. Every conflict needs a side ("source" or "target") before the merge writes anything.
- A branch merged into main closes and takes no more writes. A merge into another branch leaves the source open. Merging main into a branch drops the branch's texts that main now has, and moves the base of the ones it keeps.
- Change sets made on a branch have `change_set.branch`; a merge change set has `merged_branch` (the source, or "main"). Both are names, so they survive deleting the branch. `branch.fork_change_number` places the fork in the tree. Change numbers are one sequence per project.
- API tokens are stored as SHA-256 hashes and shown once. Change sets keep the token's name, so they survive revoking.
- Soroi Account signs people in (`@soroi/auth`, read-only here). Projects belong to the active Soroi workspace; every member may edit them. Project tokens (`cdk_`) act on their own project only and serve the CLI, CI and REST API.
- `/mcp` accepts only Soroi Account's relay token (`@soroi/mcp`), never a `cdk_` token. Account checked the workspace membership and the access setting. Tools find projects inside the relay's workspace only, and read access does not register write tools.
- Tables live in the `translate` Postgres schema of the shared suite database, next to `auth`. User ids are Soroi uuids without foreign keys; queries join `auth.users` (`platform/auth-tables.ts`) for names.
- In-app editor grants (`overlay_grant`) are made only by a person clicking Allow on `/overlay/connect`, which shows the origin. The overlay API answers a grant only when the request's `Origin` equals the grant's origin and the person is still a member of the project's workspace. Never accept API tokens (`cdk_`) there, and never send grants to another origin.
- `overlay/` is the in-page script, bundled to `public/overlay.js`. It runs inside other people's apps: no dependencies, all UI in a shadow root, and the page CSS only outlines marked texts.
- Live cursors in the in-page editor poll `/api/overlay/presence`. The server keeps them in memory (`overlay/server/presence.ts`) per project, origin and path, for a few seconds. With more than one server process, people on different processes do not see each other.

## Data loading

Page data comes from route loaders (`ensureQueryData`) and renders on the server. No `useEffect` fetching and no layout shift after hydration.
