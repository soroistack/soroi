# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest, date-fns with `@date-fns/tz`. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Calendar is lean on purpose: calendars, events with simple repeats, sharing, other people's calendars, Notes pages with a date, day/week/month views and MCP tools. Do not add invites, RSVPs, reminders, exceptions to a series or Google/iCal sync without a decision in KAA-33. Dayglass and the mobile apps will sync through this backend later.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Data rules

- Tables live in the Postgres schema `calendar` of the shared `soroi` database. Migrations go to `drizzle.__calendar_migrations`.
- The owner has all rights on a calendar. Everyone else gets the stronger of `calendar.workspace_access` and their own `share` row. Only the owner changes the calendar, its sharing or deletes it.
- A `subscription` row puts a calendar in a person's list, `active` shows or hides it. Own calendars are always listed. A shared calendar shows only after the person adds it.
- Everyone has at least one own calendar. `listCalendars` makes "Personal" on first use; the last own calendar cannot be deleted.
- Timed events are `timestamptz`, shown in the viewer's zone (the `tz` cookie, UTC before the browser sets it). Whole-day events start at UTC midnight and their end is exclusive.
- Repeats are expanded on read (`features/events/repeat.ts`), counted from the first start, on the wall-clock time of the viewer's zone. A change or delete applies to the whole series.
- Notes tasks come from `notes.page.plan` with raw SQL, read-only. The plan JSON is the same as in desktop soroi-notes `plan.rs`. In production `soroi_calendar` needs the grant in `ops/launch/roles.sql`; without it Calendar works without tasks.
- Day keys are `YYYY-MM-DD` strings, and day math runs in UTC (`features/views/days.ts`). Labels use date-fns, not `Intl`, so server and client render the same text.
