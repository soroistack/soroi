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
- Account's only tables are the Soroi MCP's, in schema `mcp` (`features/mcp/server/migrations.ts`, run by `scripts/migrate.ts` and the release command after `auth.migrate()`). Append migrations; never edit a shipped one. Workspace changes here (members, roles, removal) apply in every app at once. The only direct writes to the auth schema are the name change in `features/profile/functions.ts` and the member colour (`auth.members.color`, added by mcp migration 2, set in `features/workspace/functions.ts`), because `@soroi/auth` has no call for them. Every app reads the colour with `assignMemberColors` from `@soroi/suite`.

## Soroi MCP

- Account serves the one MCP for every app at `/mcp` and is its OAuth 2.1 server (`createOAuthServer` from `@soroi/auth`, tables in `auth`). `/oauth/authorize` sends a signed-in person to `/connect`, the consent page. A session from an API token can never connect an agent.
- `mcp.connections`: one row per agent of one person (user + OAuth client). Its id is the agent's id in every app (Deploy's MCP actor `tokenId`). Connecting the same client again keeps the id. Disconnecting sets `revoked_at` and deletes the client's tokens.
- `mcp.access`: per person, workspace and app `off`, `read` or `write`. A missing row is `DEFAULT_ACCESS`. All agents of the person share it. The `/agents` page (nav "MCP") and the consent page edit it for the session's active workspace only, like the other settings pages. Its "All apps" row sets every app at once.
- The gateway (`features/mcp/server/gateway.ts`) lists each reachable app's tools as `<app>_<tool>` with an added `workspace` argument, and forwards each call to the app's `/mcp` with a relay token (`@soroi/mcp`, signed with `AUTH_SECRET`, 60 seconds, one app and workspace). Account checks membership and access before it signs. Local dev reaches every MCP app; production only `liveApps`.
- UI code imports `@soroi/mcp/apps`. The package root has `node:crypto` and must not reach the browser bundle.
