# AGENTS.md

Rules the code does not show. The stack and structure follow Dokkr (`~/Code/dokkr/AGENTS.md`).

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. Ask before every commit.

## Structure

- Feature folders: `src/features/<name>/{components,server}`, shared code in `<name>.ts`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes.
- `src/features/sync/sync-format.ts` is bundled into the CLI. Keep it free of imports.

## Data rules

- Every text change goes through `applyChanges` (`features/translations/server/apply-changes.ts`) or `publishDrafts`. Never write `translation` or `translation_key` rows anywhere else: the history depends on it.
- Comments (`key_comment`) and places (`key_location`) do not change texts, so they have no change set. People delete only their own comments.
- The in-page editor records places only for URLs on its grant's own origin.
- A text may be stale when another language's text was replaced after it (`translation.synced_at` < the other's `content_changed_at`). `findStaleLocales` and the SQL in `queries.ts` must agree, and `overlay/sync-state.ts` mirrors them. Filling an empty text, or updating a stale one, sets no `content_changed_at`.
- Every change set needs a message that says why. The UI, the CLI and MCP all require one.
- The app is the source of truth. `translate push` adds new keys and fills empty texts only. It overwrites texts only with `--overwrite`.
- Drafts never reach `translate pull` unless it runs with `--drafts`.
- API tokens are stored as SHA-256 hashes and shown once. Change sets keep the token's name, so they survive revoking.
- Soroi Account signs people in (`@soroi/auth`, read-only here). Projects belong to the active Soroi workspace; every member may edit them. Project tokens (`cdk_`) act on their own project only and serve the CLI, CI and REST API.
- `/mcp` accepts only Soroi Account's relay token (`@soroi/mcp`), never a `cdk_` token. Account checked the workspace membership and the access setting. Tools find projects inside the relay's workspace only, and read access does not register write tools.
- Tables live in the `translate` Postgres schema of the shared suite database, next to `auth`. User ids are Soroi uuids without foreign keys; queries join `auth.users` (`platform/auth-tables.ts`) for names.
- In-app editor grants (`overlay_grant`) are made only by a person clicking Allow on `/overlay/connect`, which shows the origin. The overlay API answers a grant only when the request's `Origin` equals the grant's origin. Never accept API tokens (`cdk_`) there, and never send grants to another origin.
- `overlay/` is the in-page script, bundled to `public/overlay.js`. It runs inside other people's apps: no dependencies, all UI in a shadow root, and the page CSS only outlines marked texts.

## Data loading

Page data comes from route loaders (`ensureQueryData`) and renders on the server. No `useEffect` fetching and no layout shift after hydration.
