# Soroi Split

Shared expenses for trips, flats and teams: who paid, who owes whom, and the fewest payments to settle up. Issue: KAA-17.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "split" schema
pnpm db:migrate:test
pnpm seed              # "Trip to Tartu", "Flat on Kadaka tee" and "Ski week in Åre" in Acme
pnpm dev               # http://split.soroi.localhost:3160
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed), or open `/auth/dev` when `DEV_LOGIN` is set.

## What it does

- Groups of the workspace, with your own balance in each and what you are owed and owe overall.
- People: workspace members, or guests by name who need no account. A guest can be linked to a member later.
- Expenses: what for, amount (`12.40+8.60` adds up), date and note. One or several payers. Split equally, by exact amounts, by percent or by shares; a new split mode starts from an even split.
- Payments back from one person to another, also straight from the settle-up plan.
- Balances per person and the settle-up plan with the fewest payments.
- Delete with Undo, CSV download of a group, ⌘K to jump between groups and apps.
- MCP tools for the user's own agent: list and read groups, create groups, add people, add expenses, record payments, delete entries.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
