# Soroi Monitor

Everything that can go wrong in your apps, in one app (the app id stays `errors`):

- Errors: an SDK sends them, Monitor groups them into issues, and you resolve them. Linear: TSC-303. "Hibi" was its working name.
- Uptime: monitors check URLs on an interval, keep 90 days of history, and show on public status pages with incidents, maintenance and postmortems. It was the separate app Soroi Status (KAA-62).

Errors, issues, events and bug reports live in SQLite (`.data/`). Monitors, incidents and status pages live in the `status` schema of the suite Postgres.

## Run the demo

```sh
pnpm install
cp .env.example .env   # set AUTH_SECRET
createdb soroi_errors_test
pnpm db:migrate        # the "status" schema (auth tables too, when Account has not made them)
pnpm db:migrate:test
pnpm seed   # wipes .data/hibi.db, then adds 4 projects and a week of errors
pnpm seed:status   # monitors, 90 days of history, incidents and a status page
# Without Account running: set DEV_LOGIN=mari@soroi.test in .env and open /auth/dev.
pnpm dev    # Soroi Monitor on http://errors.soroi.localhost:3060 (also builds the SDKs). Run `pnpm seed` in apps/account first.
pnpm demo   # Demo Shop on http://localhost:3061
```

The Demo Shop has bugs on purpose. The page uses the browser SDK through one script tag. Its Node server uses `@soroi/sdk/errors`.

## SDKs

| Folder               | Package                            | Covers                                                                                                                        |
| -------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `../../packages/sdk` | `@soroi/sdk` (`@soroi/sdk/errors`) | Browsers, Node, Bun, Deno and the JS frameworks. One import: the `browser` and `node` export conditions pick the right build. |
| `sdk/php`            | `hibi/hibi-php`                    | PHP 8.1+, Laravel (auto-discovered, only `HIBI_DSN` needed), Symfony                                                          |
| `sdk/python`         | `hibi`                             | Python 3.9+, Django, Flask, FastAPI and other ASGI apps                                                                       |
| `sdk/rust`           | `soroi-errors`                     | Rust apps (desktop, CLI, server): panics, errors and bug reports. A git dependency, see `sdk/rust/README.md`.                 |

The packages are not published yet. `pnpm sdk:build` puts `public/hibi.js` (script tag), `public/sdk/hibi-js-0.1.0.tgz` and `public/sdk/hibi-0.1.0.tar.gz` on the dev server. The docs pages show the local install commands.

The guides for each framework live in `src/features/docs/guides/` and show on `/docs` and on each project's Setup tab.

## Protocol

`POST /api/<project>/events` with the project key in `X-Hibi-Key` or `?key=`. One JSON event per request. The schema is `src/features/events/protocol.ts`, and the HTTP API guide shows an example.

Bug reports that people write in the app go to `POST /api/<project>/reports` with the same key (`reportSchema` in the same file). They show on the project's Reports tab and link to the last error event before the report.

## Status pages

Public pages live at `/<slug>` and badges at `/badge/<slug>`. Links point at `status.<domain>` (`features/pages/public-url.ts`), a second domain of this app, so customers never see "errors" in the address. Local dev: http://status.soroi.localhost:3060/<slug>.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
