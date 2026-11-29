# AGENTS.md

Soroi Account is the suite's login service at account.soroi.dev. It owns users, sessions and workspaces. The stack follows the other Soroi apps: TanStack Start, tRPC, oxlint/oxfmt. Login comes from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint` and `pnpm format`. Ask before every commit.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes.
- Page data comes from route loaders. No data fetching in effects.

## Rules

- The session cookie is `soroi`, on `SOROI_DOMAIN` (every app's subdomain). Every app that reads it must use the same database, schema and cookie name.
- `trustedOrigins` is the list of Soroi app origins from `@soroi/suite`. Never add an origin the suite does not control: `?next=` may redirect to any of them.
- The account app has no tables of its own. Workspace changes here (members, roles, removal) apply in every app at once. The only direct write to the auth schema is the name change in `features/profile/functions.ts`, because `@soroi/auth` has no call for it.
