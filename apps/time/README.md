# Soroi Time

A lean time tracker for a workspace: a timer you start when you start working, a week view of your own hours, and the admin side for invoices. Issue: KAA-21. The desktop app is soroi-desktop `apps/soroi-time`; the Chrome extension is in `extension/`.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "time" schema
pnpm db:migrate:test
pnpm seed              # six weeks of hours in Acme, entries that look wrong, questions, a locked October
pnpm dev               # http://time.soroi.localhost:3165
```

Sign in as `mari@soroi.test` (owner) with the password `soroi-demo-2026` from the account seed, or open `/auth/dev` when `DEV_LOGIN` is set. `jaan@soroi.test` and `liis@soroi.test` are members.

## What it does

- Timer: a description and a project, start and stop, or add an entry by hand. One timer per person; a new one stops the old one. "Start again" holds the latest work.
- Week view of your own entries, by day, with a bar per day.
- Clients and projects. Owners and admins make and archive them.
- Team (admins): hours per person and day. A person's page fixes entries or asks about a week.
- Export (admins): pick a client and a period, get hours per project and per person as CSV, every entry as CSV, or a PDF.
- Clean up (admins): overlapping entries, entries over 10 hours, entries without a project, entries under a minute. Fix them, ask the person, or mark them as right.
- Questions: an admin asks about an entry or a period. The person gets a notice, fixes the entry or answers. Both see each change and who made it.
- Locks: an admin locks a period after it is invoiced, for one client or all. Its entries cannot change.
- MCP tools for the user's own agent: timer, entries, projects, hours report, clean-up list, questions and locks.

## Timer API

`GET /api/timer`, `POST /api/timer/start` (`{ description?, projectId? }`) and `POST /api/timer/stop` answer the running timer, recent work, the projects, today's entries and the week's total. They take a `tm_` token with the `time` scope (the desktop app gets one at `/desktop`) or the session cookie. A cookie POST must come from Time or a `chrome-extension://` origin.

## Chrome extension

`extension/` is a Manifest V3 extension with no build step. Load it with "Load unpacked" in `chrome://extensions`. It uses the Soroi sign-in of the browser. Its options switch between time.soroi.dev and the local dev server.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
