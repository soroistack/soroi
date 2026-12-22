# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest, date-fns with `@date-fns/tz`. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Calendar is lean on purpose: calendars, events with repeats (custom rules like Google's since KAA-107: every n days, weeks, months or years, weekdays, an end date or a number of times), birthdays, sharing, other people's calendars, Notes pages with a date, public holidays, day/week/month views, the Repeating page and MCP tools. Do not add invites, RSVPs, reminders or exceptions to a series without a decision in KAA-33. Calendars from iCal links are in (KAA-33, 2026-12-07): the server reads them, so web, desktop and phone show the same events. The desktop app Dayglass syncs through this backend: `/desktop` makes an `sc_` token, `events.all` gives the stored events and Dayglass expands the repeats itself. The phone app (`apps/calendar-mobile`) uses the same tRPC API with an `sc_` token.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Data rules

- Tables live in the Postgres schema `calendar` of the shared `soroi` database. Migrations go to `drizzle.__calendar_migrations`.
- Calendar ignores workspaces (KAA-33, 2026-12-07). A calendar belongs to one person, and the web, MCP and desktop show the same list whatever workspace is active. The header has no workspace switcher. Tokens and relay claims still carry a workspace; Calendar reads only the person.
- The owner has all rights on a calendar. Someone else sees it only through their own `share` row, never through a workspace. The owner can share with people who share at least one workspace with them. Only the owner changes the calendar, its sharing or deletes it.
- A `subscription` row puts a calendar in a person's list, `active` shows or hides it. Own calendars are always listed. A shared calendar shows only after the person adds it.
- Everyone has at least one own calendar. Settings (`viewer`) are per person. `listCalendars` makes "Personal" on first use; the last own calendar cannot be deleted.
- Timed events are `timestamptz`, shown in the viewer's zone (the `tz` cookie, UTC before the browser sets it). Whole-day events start at UTC midnight and their end is exclusive.
- Repeats are expanded on read (`features/events/repeat.ts`), counted from the first start, on the wall-clock time of the viewer's zone. A change or delete applies to the whole series. `repeat` is the unit; `repeat_every`, `repeat_weekdays` (weekly only, ISO 1 = Monday, empty = the start's weekday) and `repeat_count` refine it. `repeat_until` and `repeat_count` never come together. The API takes the three as optional, so the phone app and Dayglass, which do not know them yet, keep them on update. They still expand such a series as a plain one.
- Dates show as DD.MM.YYYY and times in the person's clock: `auth.users.time_format` from Soroi Account (`24h` default, `12h`), read in `getSession`. Calendar has its own date and time fields (`features/fields`), because browsers draw `type="date"` and `type="time"` in the system's format.
- The Place field offers Soroi Meet meetings that have not ended, from every workspace of the person (raw SQL on `meet.meeting`; Meet's release grants `soroi_calendar` the columns), and places from Soroi Map's public `/api/search` (2.5 s timeout). Without Meet's grant, or when Map does not answer, the field works as plain text.
- Notes tasks come from `notes.page.plan` with raw SQL, from every workspace the person is a member of. Calendar changes only `plan`, `updated_at` and `updated_by`, with the rules in `@soroi/suite/notes-plan` that Notes uses too. It also adds new open tasks as empty pages (`tasks.create`, owner request 2026-12-09). Calendar is a one-workspace app: every task it adds goes to the person's own workspace (`personalWorkspace`: the oldest one they own), with no picker (owner, 2026-12-15). A single event and a dated page convert into each other (`tasks.fromEvent`, `tasks.toEvent`, owner request 2026-12-15): the event's place and notes become the page text. A page made into an event is deleted when nothing is written on it, else it stays in Notes without its date. Dayglass reads every dated page with `tasks.all`; with `today` it gets open late tasks marked `late`, to show on today like the web. The plan JSON is the same as in desktop soroi-notes `plan.rs`. In production Notes' release grants `soroi_calendar` these columns, the insert and the delete; without them Calendar works without tasks.
- A birthday is an event with `kind = 'birthday'`: one whole day, every year, no end, no place or notes. Its title is the name; the year of its first start is the birth year, which gives the age.
- A calendar with `feed_url` comes from an iCal link (`features/feeds`). The server downloads it (no private addresses, 10 MB, 20 s), expands its repeats with ical.js for 400 days back and 2 years ahead, and replaces the calendar's events with single events. `server-plugins/feeds.ts` refreshes links older than 15 minutes. Its events are read-only (`requireCalendar` refuses `edit`); only the owner sees the link.
- Imports (`features/import`, page `/import`): the browser reads an .ics file, shows a preview and sends batches of 200. A series stays a series only when `occurrenceStarts` gives the same times as ical.js. Everything up to its last skipped or changed day comes in as single events. `event.import_id` is the iCal UID (with `/<planned start>` for a single day of a series), looked up among the person's own imports in every calendar they can change, and among all imports in the target calendar, so a second import updates and never changes what somebody else imported elsewhere. An event changed here after its import (`updated_at` > `imported_at`) is never overwritten (KAA-134).
- Event notes are text with a little Markdown (KAA-169): headings, bold, italic, lists, links and `- [ ]` checkboxes. `features/events/notes-markdown.ts` reads them line by line into React nodes, never into HTML. Notes without any of it stay a plain text field. A tick (`events.checkNote`) changes one line and saves at once. In a repeating event it counts for the whole series, like every change.
- Public holidays come from Nager.Date (no key). `calendar.holiday` caches them per country and year for 30 days; when the service is down the old rows stay. Each person picks one country (`viewer.holiday_country`).
- The phone app signs in with PKCE: `/mobile` makes an `sc_` token (`auth.tokens`, 365 days) and keeps it 2 minutes in memory for one `POST /api/connect/token` with the verifier. The token never goes in a URL. Like `/desktop`, the page sends the person to Account's `/reauth` when the sign-in is older than 15 minutes.
- Other apps open a filled-in new event with `/?title=&start=&end=&place=` (ISO times with an offset). Soroi Meet uses it for planned meetings (KAA-78). A place that is an http(s) link shows a Join button.
- Day keys are `YYYY-MM-DD` strings, and day math runs in UTC (`features/views/days.ts`). Labels use date-fns, not `Intl`, so server and client render the same text.
