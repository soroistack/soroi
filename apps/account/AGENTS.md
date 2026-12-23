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
- Account trusts the session cookie only in the browser that signed in here: `platform/browser-lock.ts` sets a host-only `account_browser` cookie next to it and hides the session from auth without it, because every other app receives the shared cookie. Read sessions only through `auth` or `lockedRequest`, never `auth.withRequest(request)`. `/unlock` gives Deploy a one-minute ticket for the same check there. Off without `DEPLOY_RELAY_SECRET`.
- `trustedOrigins` is the list of Soroi app origins from `@soroi/suite`. Never add an origin the suite does not control: `?next=` may redirect to any of them.
- Account's own tables live in schema `mcp` (Soroi MCP, `features/mcp/server/migrations.ts`), schema `keys` (Soroi project keys for the `soroi` npm package, `features/keys/server/migrations.ts`) and schema `billing` (`features/billing/server/migrations.ts`). `scripts/migrate.ts` and the release command run all three after `auth.migrate()`. Append migrations; never edit a shipped one. Errors, Analytics and Issues read `keys.project_keys` with `@soroi/suite/project-keys` (grants in `features/app-access/server/grants.ts`); the secret key is stored only as a SHA-256 hash. Workspace changes here (members, roles, removal) apply in every app at once. The only direct writes to the auth schema are the name change and the time format (`auth.users.time_format`, `24h` or `12h`, added by mcp migration 4, read by every app's role) in `features/profile/functions.ts`, the pinned apps and the signup answer (`auth.users.pinned_apps`, read by every app's role with `readPinnedApps` from `@soroi/suite`, and `auth.users.signup_uses`, read by Account only; both added by mcp migration 6) in `features/pinned-apps/functions.ts`, and the member colour (`auth.members.color`, added by mcp migration 2, set in `features/workspace/functions.ts`), because `@soroi/auth` has no call for them. Every app reads the colour with `assignMemberColors` from `@soroi/suite`.

- One person has one account with several confirmed e-mails (KAA-153). `auth.users.email` is the main one, `auth.user_emails` has the others, `auth.members.email` is the one picked for a workspace (null follows the main one). An extra e-mail signs in with the password and accepts invites. Only the main one resets the password, gets notices and links a new Google account at sign-in, so a company that takes back an address cannot get into the account. Accounts are never merged. Member lists in every app show `coalesce(to_jsonb(members)->>'email', users.email)`. Notes and Split match their own invites with `readExtraEmails` from `@soroi/suite/extra-emails`.

## Soroi MCP

- Account serves the one MCP for every app at `/mcp` and is its OAuth 2.1 server (`createOAuthServer` from `@soroi/auth`, tables in `auth`). `/oauth/authorize` sends a signed-in person to `/connect`, the consent page. A session from an API token can never connect an agent.
- `mcp.connections`: one row per agent of one person (user + OAuth client). Its id is the agent's id in every app (Deploy's MCP actor `tokenId`). Connecting the same client again keeps the id. Disconnecting sets `revoked_at` and deletes the client's tokens. `workspace_id` is the one workspace the agent works in, picked on the consent page; null for agents connected before the pick (they reach every workspace). `label` is the person's own name for it, which apps get as `clientName`.
- `mcp.connection_access`: per agent, workspace and app `off`, `read` or `write`. A missing row is `DEFAULT_ACCESS`. Each agent has its own, so two Claude Code logins can get different access. The consent page sets it with the workspace; the `/agents` page (nav "MCP") changes name, workspace and access per agent, live. Its "All apps" row sets every app at once. `mcp.access` (one setting per person) is no longer read; migration 3 copied it to every active agent.
- The gateway (`features/mcp/server/gateway.ts`) lists each reachable app's tools as `<app>_<tool>` (plus a `workspace` argument and `list_workspaces` only for agents without a picked workspace), and forwards each call to the app's `/mcp` with a relay token (`@soroi/mcp`, signed with `AUTH_SECRET`, for Deploy with `DEPLOY_RELAY_SECRET`, 60 seconds, one app and workspace). Account checks membership and access before it signs. Local dev reaches every MCP app; production only `liveApps`; a self-hosted suite the apps in `SOROI_APPS` (`appRuns`).
- The steps to connect each agent (Claude Code, Codex, ChatGPT and others) are in `features/mcp/agents.ts`. Check the agent's official docs before you change them. Every agent there registers with dynamic client registration.
- UI code imports `@soroi/mcp/apps`. The package root has `node:crypto` and must not reach the browser bundle.

## Billing

- `docs/plans/account-billing.md` (repo root) has the design and the steps of the move from Deploy. Account takes no money yet and has no Stripe key.
- The Billing page (`/billing`) is for owners and admins (`canSeeBilling`). The check is in `loadBillingPage`, before any read. The card, company details and invoices come live from Deploy's `/api/billing/summary`, which checks the role again.
- `POST /api/billing/charges`: an app reports a charge, signed with a secret that only Account and that app hold (`@soroi/suite/billing`), never `AUTH_SECRET`. `billing.charges` keeps it once per app and key. Amounts are whole cents without VAT.
- Database tests need `TEST_DATABASE_URL` and skip without it.

## Soroi project keys

- Keys page (`/keys`, nav "Keys"): owners and admins make and revoke keys; members see them. One key per project: a public key `pk_…` (stored as is) and a secret key `sk_…` (shown once, stored as a hash), with the products it may use (`errors`, `analytics`, `issues`, `email`).
- `POST /api/sdk/email` sends e-mail for the SDK's `email` product with the secret key, from Account's `EMAIL_FROM` address with the workspace's (or the given) sender name. 100 recipients a day per key (`keys.email_sends`). No CORS: server code only.
