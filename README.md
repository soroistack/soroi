# Soroi

All your apps, one login: the same people and workspaces in every app, and ⌘K to switch between them.

## Apps

| Folder | App | Status |
| --- | --- | --- |
| `apps/site` | soroi.dev landing page | first pass |
| `apps/git` | Soroi Git (was PlainGit) | v0.1.0 |
| `apps/deploy` | Soroi Deploy (was Dokkr) | in production |
| `apps/monitor` | Soroi Monitor: errors, uptime and status pages (was Errors and Status) | demo |
| `apps/analytics` | Soroi Analytics (was Glance) | MVP |
| `apps/translate` | Soroi Translate (was Copydeck) | v1 |
| `apps/secrets` | Soroi Secrets (was Kura) | first pass |
| `apps/design` | Soroi Design (was Kata) | first pass |
| `apps/notes` | Soroi Notes | MVP |
| `apps/issues` | Soroi Issues (was Kanbanana) | first pass |
| `apps/meet` | Soroi Meet | first pass |
| `apps/apis` | Soroi APIs | first pass |

## Packages

| Folder | Package |
| --- | --- |
| `packages/auth` | `@soroi/auth`, login and sign-up for all apps |
| `packages/suite` | `@soroi/suite`, the app list, URLs and logos |
| `packages/ui` | `@soroi/ui`, the shared theme, primitives and app header |
| `packages/laravel-apis` | `soroi/laravel-apis` on Packagist, API docs inside a Laravel or Nova app |
| `packages/node-apis` | `@soroi/apis` on npm, API docs inside a Node app |
| `packages/python-apis` | `soroi-apis` on PyPI, API docs inside a Python app |

Each app keeps its own `package.json`, lockfile and README for now. Run commands inside the app folder, for example `cd apps/deploy && pnpm dev`. The old names still appear inside the apps until the rebrand.

## Local dev

Every app runs on `<app>.soroi.localhost:<port>` and shares one session cookie on `soroi.localhost`. Use Node 24 (`fnm use 24`).

1. Create the suite database on the local Postgres: `createdb soroi`. Secrets, Translate and Design keep their tables there too (Translate and Design in their own schema). Analytics uses `soroi_analytics`, Monitor keeps errors in SQLite and uptime in the `status` schema.
2. In `apps/account`: `cp .env.example .env`, set `AUTH_SECRET`, then `pnpm db:migrate && pnpm seed`. It makes the demo people (`mari@soroi.test`, `dev@`, `jaan@`, `liis@`, password `soroi-demo-2026`) and the workspaces Acme and Side projects.
3. In each other app: `cp .env.example .env`, set `AUTH_SECRET`, run its migrations and seed, then `pnpm dev`.

| App | Local URL |
| --- | --- |
| Site | http://soroi.localhost:3080 |
| Account | http://account.soroi.localhost:3075 |
| Git | http://git.soroi.localhost:3005 (suite mode: see `apps/git/AGENTS.md`) |
| Deploy | http://deploy.soroi.localhost:3010 (own login for now) |
| Monitor | http://monitor.soroi.localhost:3060 (status pages on status.soroi.localhost:3060) |
| Analytics | http://analytics.soroi.localhost:3014 |
| Translate | http://translate.soroi.localhost:3055 |
| Secrets | http://secrets.soroi.localhost:3086 |
| Design | http://design.soroi.localhost:3095 |
| Notes | http://notes.soroi.localhost:3070 |
| Issues | http://issues.soroi.localhost:3017 |
| Meet | http://meet.soroi.localhost:3235 |
| APIs | http://apis.soroi.localhost:3265 |

Production still runs the old repos (Dokkr, Glance, PlainGit). Nothing here deploys yet.

## Licence

[AGPL-3.0](LICENSE), except the code you put into your own projects, which is MIT:

- `packages/auth`
- `packages/sdk`
- `packages/laravel-apis`, `packages/node-apis` and `packages/python-apis`
- `apps/monitor/sdk` (JavaScript, PHP, Python)
