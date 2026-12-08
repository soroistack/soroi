# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest, date-fns with `@date-fns/tz`. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Status is lean on purpose (KAA-62): monitors with HTTP checks, 90 days of history, public status pages with a badge, incidents with updates, scheduled maintenance, Markdown postmortems and MCP tools. Alerts, subscribers, auto-incidents, custom domains and links to Errors and Deploy come later; do not add them without a decision in KAA-62. AI works only through the MCP tools.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects. Live pages refetch in the background (`refetchInterval`), never with a loader.

## Data rules

- Tables live in the Postgres schema `status` of the shared `soroi` database. Migrations go to `drizzle.__status_migrations`.
- Everything belongs to a workspace. Every member reads and changes every monitor, incident and page.
- Checks run in the app's own process (`server-plugins/checks.ts`, every 10 s), from one place. `runDueChecks` claims due monitors with `for update skip locked` and moves `next_check_at` first, so two app instances never check the same monitor twice.
- A check is a GET with redirects (5 at most, each host checked again), a 10 s timeout and no private addresses in production. Up: a 2xx (or the expected status) and the keyword in the first 1 MB. Slow: up but slower than `slow_ms`.
- State: down after 2 failed checks in a row (`FAILS_TO_DOWN`); after a failure the next check runs in 30 s. One slow check makes it degraded, one good check operational. `unknown` until the first check and after a rule change.
- Shown state = check state, raised by open incidents on the monitor and replaced by maintenance during its window (`shownState`). An incident or maintenance without monitors covers every monitor of the workspace.
- History: `check` keeps raw checks for 30 days (the chart and the last checks). `monitor_day` keeps counts per UTC day for uptime and the 90-day bar. Checks during maintenance count apart and are not downtime. Uptime = (checks - maintenance - down) / (checks - maintenance); degraded counts as up.
- Maintenance status follows its window (`currentStatus`) unless an update says `in_progress` or `completed` early. Incidents stay open until an update says `resolved`.
- Public pages live at `/<slug>`, unique over all workspaces. A slug cannot be a first path segment of the app (`pages/slug.ts`). Drafts show only to members of the workspace, as a preview. The public page never shows monitor URLs, only the page's own names.
- A page shows incidents that touch one of its monitors, and incidents without monitors. Past incidents: the last 14 days.
- `/badge/<slug>` is a plain Nitro route (see `nitro.config.ts`), because in dev Nitro hands `<img>` requests to Vite unless a Nitro route matches. It shows only published pages.
- Markdown (updates and postmortems) goes through `features/markdown/render.ts`: raw HTML prints as text, links keep only http(s), mailto and relative addresses, images are dropped.
- Times print in the viewer's zone from the `soroi_tz` cookie (UTC on the very first visit). Labels use date-fns, not `Intl`, so server and client render the same text.
