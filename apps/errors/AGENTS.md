# AGENTS.md

Rules the code does not show. The stack and structure follow Dokkr and Copydeck: TanStack Start, tRPC, Drizzle, oxlint/oxfmt, vitest. SQLite (better-sqlite3) in `.data/`, migrated on start.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. Ask before every commit.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes.
- UI code imports types from `issue-types.ts`, never from `server/`.

## Data rules

- Every event goes through `ingestEvent` (`features/events/server/ingest.ts`). It owns grouping and regressions.
- Every SDK sends the protocol in `features/events/protocol.ts`. Change the SDKs (`packages/sdk/src/errors` = `@soroi/sdk/errors`, `sdk/php`, `sdk/python`, `sdk/rust`) together with it. The `@soroi/sdk` package also sends to `/api/sdk/events` and `/api/sdk/reports` with a Soroi project key (`X-Soroi-Key` or `?key=`, checked against Account's `keys.project_keys`); without `?project=` the key's own project is used, made on the first event (`project.soroi_key_id`).
- SDK code runs inside other people's apps: no dependencies, rate limited, never throws, never sends secret headers.
- Each guide in `features/docs/guides/` must be tried in a real app of that framework before it changes. Note in the PR which ones were tried.
- `pnpm seed` must keep working: it is the demo. It reads the demo files, so seeded frames match the real source.
- Soroi Account signs people in (`@soroi/auth`, read-only here; identity in Postgres through `IDENTITY_DATABASE_URL`). Projects belong to the active Soroi workspace: every member sees them, nobody sees another workspace's. `/docs` and the SDK endpoint `/api/<project>/events` stay public; the endpoint checks the project key.
- Node 24 (`.node-version`): `@soroi/auth` needs it. Rebuild better-sqlite3 after switching Node (`pnpm rebuild better-sqlite3`).
