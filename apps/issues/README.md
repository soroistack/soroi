<p align="center">
  <img src="public/favicon.svg" width="96" alt="Soroi Issues logo: three board columns with cards">
</p>

<h1 align="center">Soroi Issues</h1>

<p align="center">Issues on boards for small teams. Fast, plain, keyboard first.</p>

It started as Kanbanana. It now runs in the browser only, with the Soroi login and workspaces.

- Boards with drag and drop, one column per status
- Teams with keys, so issues get ids like `WEB-12`
- Status, priority, assignee, labels, Markdown descriptions and comments
- Bug reports and ideas from the users of your apps, in a Triage status (`@soroi/sdk/feedback`)
- Keys: `C` new issue, `/` search, `Ctrl+Enter` save

People, invites and workspaces are managed in Soroi Account.

## Run it locally

Needs Node 24.7 or newer, pnpm, the suite Postgres and Soroi Account on `account.soroi.localhost:3075`.

```
cp .env.example .env          # set AUTH_SECRET: openssl rand -base64 32
pnpm install
pnpm db:migrate
pnpm db:seed                  # sample issues in the Acme workspace
pnpm dev                      # http://issues.soroi.localhost:3017
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026`.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
