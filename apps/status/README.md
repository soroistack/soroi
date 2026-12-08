# Soroi Status

Uptime checks for a workspace's apps and sites, public status pages, incidents, scheduled maintenance and postmortems. Issue: KAA-62.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
cp .env.example .env   # set AUTH_SECRET
createdb soroi_status_test
pnpm db:migrate        # auth tables, then the "status" schema
pnpm db:migrate:test
pnpm seed              # monitors, 90 days of history, incidents and the page /acme in Acme
pnpm dev               # http://status.soroi.localhost:3185
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed). Without Account running, set `DEV_LOGIN=mari@soroi.test` in `.env` and open `/auth/dev`.

## What it does

- Monitors: a URL, an interval (1 min to 1 h), the expected status, an optional text the page must contain, and a slow limit. Down after two failed checks in a row.
- Per monitor: uptime for 24 hours, 7, 30 and 90 days, a bar per day, the response time of the last 24 hours and the last checks.
- Incidents: Investigating, Identified, Monitoring, Resolved, each update in Markdown. Maintenance: a planned window; its checks do not count as downtime.
- Postmortems in Markdown on resolved incidents. The app shows a prompt to copy into your own agent.
- Status pages: `/<slug>`, with the monitors, order and names you pick, a preview while it is a draft, and a badge at `/badge/<slug>`.
- MCP tools for the user's own agent: `list_monitors`, `read_status`, `list_incidents`, `get_incident`, `create_monitor`, `create_incident`, `post_incident_update`, `schedule_maintenance`, `write_postmortem`.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
