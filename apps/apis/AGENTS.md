# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

APIs is the web side of Roundtrip, a Soroi Desktop app. A team reads the descriptions of its APIs here, and an owner can publish a docs page. The desktop app works on its own. Sync with this app is an option in its settings, off by default, so never make Roundtrip need this app. There is no request runner and no editor here: descriptions come from an agent over MCP, from Roundtrip or from a file.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders and suspense queries. No data fetching in effects.
- `src/site-page` is the same reference as one script and one stylesheet, for a page inside somebody else's site. After a change there or in `features/reference`, run `pnpm build:site-page`: the result is committed in the packages that show it: `packages/laravel-apis`, `packages/node-apis` and `packages/python-apis`.
- `features/reference` draws an API for both the team and the public. It shows what it gets. What the public gets is decided on the server.

## The description

- `features/api-doc/api-doc.ts` is the format. Its field names are a contract with `apps/roundtrip/src/guide.md` in `soroi-desktop`. A new field must be optional and must be added there too. `features/mcp/server/format.ts` tells agents the same.
- `project.doc` is `json`, not `jsonb`, because `jsonb` changes the order of the keys in examples.
- Fields the format does not know are dropped. That is how a `folder` or a typed-in value never gets stored.
- `findSecrets` refuses a description with a real token. The error names the place, never the value.

## The public page

- `publicApi` in `features/publishing/public-doc.ts` is the only way to a public page. It names every field that goes out. Never spread an endpoint, a step or a server there.
- Never public: `source`, `watch`, `inside`, `cases`, servers the owner did not tick, endpoints and flows the owner left out, and a flow that calls one of those.
- Off by default. Only an owner or admin of the workspace, or the person who added the API, can publish. Agents and Roundtrip cannot.
- After the first publishing, new endpoints and flows wait in `left_out` and `new_keys` until a person adds them.
- Before publishing, the same address shows a preview to members of the workspace.
- `public-page.test.ts` looks for private parts in everything a visitor can load. A new private field goes into its description.

## The packages for other sites

- They work without this app: no account, no sync, no calls to Soroi.
- `features/own-site/frameworks.ts` has the setup lines for the landing and the "Add an API" page. Keep them the same as the READMEs of the packages.
- `pnpm build:site-page` must be fresh before a release. Put the new number in `package.json` or `pyproject.toml`. Laravel has only the tag.
- npm: `pnpm publish` in `packages/node-apis`. The owner signs in. A new version takes a few minutes to show up.
- PyPI: `uv build && uv publish` in `packages/python-apis`. The owner gives the token.
- Packagist reads `soroistack/laravel-apis`, a copy of `packages/laravel-apis`. Never commit there. Run `git subtree split --prefix=packages/laravel-apis origin/main`, push the commit it prints to `main` of that repo, then push a tag like `v0.1.1`.

## Data rules

- Tables live in the Postgres schema `apis` of the shared `soroi` database. Migrations go to `drizzle.__apis_migrations`.
- A public address is one word after the domain, so a new top-level route needs its name in the reserved words of `address.ts`.
