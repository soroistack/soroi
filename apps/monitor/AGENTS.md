# AGENTS.md

Rules the code does not show. The stack and structure follow Dokkr and Copydeck: TanStack Start, tRPC, Drizzle, oxlint/oxfmt, vitest. Errors data in SQLite (better-sqlite3) in `.data/`, migrated on start. Uptime data in the Postgres schema `status`, migrated by `scripts/release.ts` before the server starts. date-fns with `@date-fns/tz` for times.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. Ask before every commit.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes.
- UI code imports only types from `server/` (`import type`). Errors UI uses `issue-types.ts`.

## Data rules

- Every event goes through `ingestEvent` (`features/events/server/ingest.ts`). It owns grouping and regressions.
- Every SDK sends the protocol in `features/events/protocol.ts`. Change the SDKs (`packages/sdk/src/errors` = `@soroi/sdk/errors`, `sdk/php`, `sdk/python`, `sdk/rust`) together with it. The `@soroi/sdk` package also sends to `/api/sdk/events` with a Soroi project key (`X-Soroi-Key` or `?key=`, checked against Account's `keys.project_keys`); without `?project=` the key's own project is used, made on the first event (`project.soroi_key_id`).
- Bug reports and ideas that people write go to Soroi Issues (KAA-162, `features/feedback` there), not here. The `report` table keeps the reports from before that; nothing reads or writes it. `/events/<event id>` opens the error an issue names.
- Error e-mails (`features/alerts`) go to every workspace member when an issue is new or comes back: `ingestEvent` sets `alertPending`, `server-plugins/alerts.ts` sends every 30 s. One e-mail per project in 15 minutes lists everything that waited. They go through Soroi Send: without `SOROI_SEND_KEY` production sends nothing.
- The JavaScript SDK reports `console.error` as an error. An explicit capture of the same error in the same tick wins, because it has the request.
- SDK code runs inside other people's apps: no dependencies, rate limited, never throws, never sends secret headers.
- Each guide in `features/docs/guides/` must be tried in a real app of that framework before it changes. Note in the PR which ones were tried.
- `pnpm seed` must keep working: it is the demo. It reads the demo files, so seeded frames match the real source.
- Soroi Account signs people in (`@soroi/auth`, read-only here; identity in Postgres through `POSTGRES_URL`). Projects belong to the active Soroi workspace: every member sees them, nobody sees another workspace's. `/docs` and the SDK endpoint `/api/<project>/events` stay public; the endpoint checks the project key.
- Node 24 (`.node-version`): `@soroi/auth` needs it. Rebuild better-sqlite3 after switching Node (`pnpm rebuild better-sqlite3`).

## Uptime rules

Scope (KAA-62): monitors with HTTP checks, 90 days of history, public status pages with a badge, incidents with updates, scheduled maintenance, Markdown postmortems and MCP tools. Uptime alerts, subscribers, auto-incidents, custom domains and links between errors and incidents come later; do not add them without a decision.

- Uptime tables live in the Postgres schema `status` of the shared `soroi` database (`platform/postgres.ts`, `statusDb`). Migrations are in `drizzle-status/` (`pnpm db:generate:status`) and go to `drizzle.__status_migrations`.
- Checks run in the app's own process (`server-plugins/checks.ts`, every 10 s), from one place. `runDueChecks` claims due monitors with `for update skip locked` and moves `next_check_at` first, so two app instances never check the same monitor twice.
- A check is a GET with redirects (5 at most, each host checked again), a 10 s timeout and no private addresses in production. The check is on the address the connection uses (`guardedLookup`), not on a lookup before it. Up: a 2xx (or the expected status) and the keyword in the first 1 MB. Slow: up but slower than `slow_ms`.
- State: down after 2 failed checks in a row (`FAILS_TO_DOWN`); after a failure the next check runs in 30 s. One slow check makes it degraded, one good check operational. `unknown` until the first check and after a rule change.
- Shown state = check state, raised by open incidents on the monitor and replaced by maintenance during its window (`shownState`). An incident or maintenance without monitors covers every monitor of the workspace.
- History: `check` keeps raw checks for 30 days (the chart and the last checks). `monitor_day` keeps counts per UTC day for uptime and the 90-day bar. Checks during maintenance count apart and are not downtime. Uptime = (checks - maintenance - down) / (checks - maintenance); degraded counts as up.
- Maintenance status follows its window (`currentStatus`) unless an update says `in_progress` or `completed` early. Incidents stay open until an update says `resolved`.
- Public pages live at `/<slug>` and are linked on `status.<domain>`, unique over all workspaces. A slug cannot be a first path segment of the app (`pages/slug.ts`). Drafts show only to members of the workspace, as a preview. The public page never shows monitor URLs, only the page's own names.
- A page shows incidents that touch one of its monitors, and incidents without monitors. Past incidents: the last 14 days.
- `/badge/<slug>` is a plain Nitro route (see `nitro.config.ts`), because in dev Nitro hands `<img>` requests to Vite unless a Nitro route matches. It shows only published pages.
- Markdown (updates and postmortems) goes through `features/markdown/render.ts`: raw HTML prints as text, links keep only http(s), mailto and relative addresses, images are dropped.
- Times print in the viewer's zone from the `soroi_tz` cookie (UTC on the very first visit). Labels use date-fns, not `Intl`, so server and client render the same text.
