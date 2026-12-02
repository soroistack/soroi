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
- Comments (`key_comment`) and places (`key_location`) do not change texts, so they have no change set. People delete only their own comments.
- The in-page editor records places only for URLs on its grant's own origin.
- A text may be stale when another language's text was replaced after it (`translation.synced_at` < the other's `content_changed_at`). `findStaleLocales` and the SQL in `queries.ts` must agree, and `overlay/sync-state.ts` mirrors them. Filling an empty text, or updating a stale one, sets no `content_changed_at`.
- Every change set needs a message that says why. The UI, the CLI and MCP all require one.
- The app is the source of truth. `translate push` adds new keys and fills empty texts only. It overwrites texts only with `--overwrite`.
- Branch texts never reach `translate pull` unless it runs with `--branch`. A branch stores only what it changed (`branch_text` with main's text at that time as `base_value`) and the keys it added (`branch_key`). Reads lay it over main.
- A merge is a conflict when main's text now differs from both `base_value` and the branch's text, or main deleted the key. Every conflict needs a side ("branch" or "main") before the merge writes anything. A merged branch takes no more writes.
- Change sets made on a branch have `change_set.branch`; the merge change set on main has `merged_branch`. Both are names, so they survive deleting the branch. Change numbers are one sequence per project.
- API tokens are stored as SHA-256 hashes and shown once. Change sets keep the token's name, so they survive revoking.
- Soroi Account signs people in (`@soroi/auth`, read-only here). Projects belong to the active Soroi workspace; every member may edit them. Project tokens act on their own project only.
- Tables live in the `translate` Postgres schema of the shared suite database, next to `auth`. User ids are Soroi uuids without foreign keys; queries join `auth.users` (`platform/auth-tables.ts`) for names.
- In-app editor grants (`overlay_grant`) are made only by a person clicking Allow on `/overlay/connect`, which shows the origin. The overlay API answers a grant only when the request's `Origin` equals the grant's origin. Never accept API tokens (`cdk_`) there, and never send grants to another origin.
- `overlay/` is the in-page script, bundled to `public/overlay.js`. It runs inside other people's apps: no dependencies, all UI in a shadow root, and the page CSS only outlines marked texts.

## Data loading

Page data comes from route loaders (`ensureQueryData`) and renders on the server. No `useEffect` fetching and no layout shift after hydration.
