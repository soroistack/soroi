# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Time is a minimal Solidtime: a timer, a week view, clients and projects, export for invoices, clean-up, questions and locks (KAA-21). Do not add big reports, budgets, time off or payroll without a decision in KAA-21. AI works only through the MCP tools.

Prices: one hourly rate per client, in euro cents (`client.hourly_rate`). Only owners and admins see it. An export amount is the project's hours, rounded as the export shows them, times the client's rate.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Data rules

- Tables live in the Postgres schema `time` of the shared `soroi` database. Migrations go to `drizzle.__time_migrations`.
- Members see and change only their own entries. Owners and admins see and change everyone's.
- One running timer per person (`entry_one_running`). Starting a timer stops the running one.
- An entry counts on the day it starts, in the person's time zone. The browser sends its zone in the `soroi_tz` cookie; the server keeps the last one in `time.person`, for MCP and the desktop app.
- Every create, change and delete of an entry writes `entry_change` with the before and after. Questions show these changes.
- A lock covers whole days in the admin's time zone, for one client or every client (`client_id` null). Entries in a lock cannot be created, changed, moved into it or deleted, also by admins. Unlock first.
- A question's notice: someone else acted after you last opened it (`activity_at` and `question_read`). A change to an entry in a question counts as activity.
- The desktop app and the extension use only `/api/timer`. Keep its answer stable; the desktop app parses it in `src/remote.rs`.
