# Soroi Calendar

Calendars for a workspace. Keep several calendars, choose per calendar who sees it, add other people's calendars to your list and turn each one on or off. Soroi Notes pages with a date show on their day. Issue: KAA-33.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login. Run the Notes migrations too, so Notes tasks show.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "calendar" schema
pnpm db:migrate:test
pnpm seed              # calendars and this week's events for Mari, Jaan and Liis in Acme
pnpm dev               # http://calendar.soroi.localhost:3130
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed).

## What it does

- Day, week and month views. Keys: `t` today, `n` new event, `d`/`w`/`m` views, arrows or `j`/`k` to move.
- My calendars: name, colour, and who sees it (the whole workspace, or one person at a time; "see events" or "change events").
- Other calendars: the ones shared with you that you added. The checkbox shows or hides a calendar.
- Notes: pages with a date in Soroi Notes. Tasks show a checkbox; a click opens the page in Notes.
- MCP tools for the user's own agent: list, create, change and delete events, list and create calendars, share a calendar.
