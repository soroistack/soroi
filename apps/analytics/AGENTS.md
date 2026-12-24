# AGENTS.md

Instructions for AI coding agents in this repository. Read the code to learn how things work. This file holds only decisions and rules that the code does not show.

## Before you finish a task

1. Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.
2. Add or update tests for every pure function and rule you change.

Never run `pnpm build` during normal work. Ask before every commit.

## Product

- Glance is cookieless website analytics for people who run many apps. Spec: Linear TSC-307. It is a sibling of Dokkr and PlainGit and shares their stack and design language (see `DESIGN.md`).
- The home screen is the overview of all apps, not one site. Every feature must keep it readable in under 5 seconds with 20+ apps.
- Simple on purpose: few numbers, no report builder. Pageviews only: no goals, custom events, funnels, revenue, shared links, Search Console or ad-platform integrations.
- The overview compares apps on one chart. Growth mode indexes each app to its own 14-day average, so small apps compare with big ones.
- No banner needed: no cookies, no `localStorage` in the script, no fingerprinting. Never store an IP address or a user agent. The visitor id is a hash of salt, site, IP and user agent; the salt changes every UTC day and old salts are deleted (`features/ingest/server/salt.ts`).
- Meta and Google Ads conversion APIs would need consent. Do not add them without a product decision.
- English only. Write strings in the JSX.

## Code structure

Same as Dokkr and PlainGit:

```
src/
  routes/          thin route files: path, loader, compose feature components
  features/<name>/
    components/    UI, one component per .tsx file
    server/        router.ts (tRPC), service.ts, schema.ts (Drizzle)
    <name>.ts      shared constants, zod schemas, pure functions
    *.test.ts      tests next to the code
  ui/              design system primitives
  platform/        env, db, tRPC wiring, root router, schema list
```

- No `lib/`, `utils`, `helpers`, `common` or `misc`. Name each file for the one thing it holds.
- `features/*/server/**` is server-only. Lint stops UI code from importing it; `import type` is allowed.
- Plain functions and objects. No classes, no decorators (lint enforces it).
- `useEffect` and `useQuery` need a `// effect:` or `// client-query:` reason comment (lint enforces it). Page data comes from route loaders with `ensureQueryData` and `useSuspenseQuery`.
- Read env only through `~/platform/env`.

## Data

- Postgres, Drizzle with `casing: "snake_case"`. Every schema change ships with a migration from `pnpm db:generate`. Never `drizzle-kit push`.
- Database sessions run in UTC. Days are UTC days everywhere (`dayKeys`, `to_char(at, 'YYYY-MM-DD')`).
- Unique visitors of a range = the sum of daily unique visitors, because ids change every day.
- Sources count only entry pageviews (`event.entry`): the first pageview of a page load that did not come from the site itself.
- `public/script.js` is hand-minified and must stay under 2 KB (a test checks it). It sends `text/plain` beacons, so browsers send no preflight.
- The ingest endpoint answers 202 to dropped events too, so bots learn nothing. In development it also accepts pages on localhost.

## MCP

- Agents connect to the Soroi MCP in Account (`account.soroi.dev/mcp`). The person sets their access on Account's `/agents` page. Analytics has no MCP tokens or connect page of its own.
- `/mcp` is MCP over plain HTTP POST (JSON-RPC, no server push), like PlainGit. Only Account calls it. It takes only Account's relay token (`relayClaimsFromRequest` from `@soroi/mcp`), never the session cookie, and answers `tools/list` and `tools/call` without `initialize`.
- Every tool has a `write` flag. Read access hides the write tools from `tools/list` and refuses calls to them.
- Tools live in `features/mcp/server/tools.ts`; each input schema is a zod schema turned into JSON Schema. Tools call feature services, never the database directly.
- No MCP tool deletes apps or visits. Keep destructive actions in the UI.

## Accounts

- Soroi Account (`apps/account`) signs people in. Analytics reads the shared `soroi` session cookie and the user and active workspace from the identity database (`IDENTITY_DATABASE_URL`) through `@soroi/auth`. It has no login pages of its own: `/login` and `/signup` redirect there.
- Sites belong to the active Soroi workspace (`site.owner_id`). Every member of the workspace sees its sites. An MCP call acts in the workspace of its relay token.
- Migration `0003_soroi_accounts` drops the old better-auth tables and deletes API tokens. Production (glance.kaarel.dev) still runs from the old repo. Before it moves to this code, map its users' sites to Soroi workspaces.

## Landing page

- `/` shows the landing page to signed-out visitors and the overview to signed-in ones. The landing page is a `Trail` page (`packages/ui/AGENTS.md`). Its demos use the real chart, bars and ingest rules with the sample sites in `features/landing/demo-sites.ts`. Every section is the area under a chart line (`AreaSheet`), and the back links read "Source: ...".

## Dev

- `pnpm dev` serves http://analytics.soroi.localhost:3014 (Node 24). Production runs from `Dockerfile` on Dokkr (glance.kaarel.dev, still from the old repo): migrations run at container start (`scripts/migrate.mjs`), `DATABASE_URL` comes from Dokkr's shared Postgres. Run `pnpm seed` in `apps/account` first, then `pnpm db:seed` adds 9 demo apps to the Acme workspace (development only).
