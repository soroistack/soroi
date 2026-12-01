# Soroi Deploy on the central login (plan, 2026-11-28)

Deploy (Dokkr) is the production control plane. Nothing changes in production until the switch below.

## Mapping
- One Soroi workspace = one Dokkr workspace, same uuid. Dokkr's `workspace` row stays as Deploy settings (Hetzner project, status, cached name); every resource foreign key stays.
- `workspace_member` goes; roles come from `auth.members` (same owner/admin/member names).
- Deploy is enabled per workspace by a CLI (`pnpm workspace:enable <email>`, replacing `owner:set`). Other Soroi workspaces see "Deploy is not enabled", so a sign-up cannot spend the owner's Hetzner token.
- Identity like Analytics: second pool `IDENTITY_DATABASE_URL`, read-only `createAuth`, read-only `auth` tables for bearer MCP requests.

## Recommended: option A
Remove better-auth completely and add a small own OAuth 2.1 server for MCP (`/oauth/register`, `/authorize` with Soroi session, `/token` with PKCE S256 and refresh rotation, `/revoke`). `mcp_grant`, consent, spend caps and approvals stay. Existing OAuth clients and hashed tokens can be copied over. Effort L. Stopgap option B keeps better-auth only as the OAuth server behind a session bridge (M, two session systems). Option C, an OAuth server in Soroi Account for the whole suite, is the long-term direction.

## Rules for every option
- Never host untrusted apps under soroi.dev: the `soroi` cookie reaches every subdomain. Add `soroi.dev` to `RESERVED_DOMAINS`.
- Deploy must start and report healthy without the identity database; containers keep running anyway.
- Node 24 (`@soroi/auth`) everywhere Dokkr pins Node 22.
- Dokkr moves to deploy.soroi.dev for the cookie; dokkr.kaarel.dev stays for agents and webhooks.

## Production switch (later)
1. Freeze (no running plan or build), avoid 01:00–02:00 UTC backups.
2. `pg_dump` dokkr and identity databases.
3. Build the monorepo release in a new folder; old `/root/dokkr` untouched.
4. `pm2 stop dokkr` (containers, Caddy and agents keep apps up).
5. Migration 1 (drop user FKs and `workspace_member`, add OAuth tables), then `scripts/ops/import-soroi-identity.ts --apply`: create the Soroi workspace with the Dokkr workspace id, remap the owner's user id in every user column, jsonb actor and audit rows, copy OAuth clients/tokens. Sessions are not migrated.
6. `.env`: `BASE_URL=https://deploy.soroi.dev`, `IDENTITY_DATABASE_URL`, `SOROI_DOMAIN`, Node 24.
7. Add deploy.soroi.dev to local Caddy sites, keep dokkr.kaarel.dev.
8. Start, check `/api/health`, smoke test, reconnect MCP.
9. Point the GitHub App URLs at deploy.soroi.dev; keep agent/webhook/deploy paths on dokkr.kaarel.dev.
10. Move the deploy workflow to the monorepo (path filter `apps/deploy/**`), remove the old repo's `HOST` secret.
11. After 1–2 quiet weeks, migration 2 drops the better-auth tables.
Rollback until migration 2: stop new Dokkr, `pg_restore --clean`, start the old build on Node 22, revert GitHub App URLs.

## Decisions (owner, 2026-11-29)
- Option A.
- Anyone with access to the workspace may approve or reject plans. Finer roles come later with per-app permissions (see `per-app-permissions.md`).
- Deploy does not require 2FA. Soroi Account offers 2FA and recommends it (TSC-308 moves there).

## Status (2026-11-29): code done, production untouched
Option A is built in `apps/deploy`, uncommitted on branch `suite-first-pass`. Production still runs the old build from `/root/dokkr`.
- better-auth is gone. `@soroi/auth` reads the `soroi` cookie from a lazy second pool (`IDENTITY_DATABASE_URL`); `/api/health` stays ok without it. Signed-out visits go to the Account login and back.
- Own OAuth 2.1 server for MCP: `/oauth/register` (20/h per IP), `/oauth/authorize` (Soroi session, consent page), `/oauth/token` (PKCE S256 only, refresh rotation with reuse detection), `/oauth/revoke`, RFC 8414/9728 metadata. `/api/auth/mcp/token` stays as an alias. `mcp_grant`, consent, spend caps and approvals unchanged.
- `workspace_member` is gone; roles come from `auth.members`. `pnpm workspace:enable <email|name|id>` replaces `owner:set`; other workspaces get `/not-enabled`. Rename moved to Account (operation, procedure and MCP tool removed).
- tRPC reads only the cookie, so approve/reject come from a browser session; any member may approve. Superadmin: owner e-mail with a Google session (any browser session in development). No 2FA requirement.
- `soroi.dev` is in `RESERVED_DOMAINS`. Node 24.22.3 in `.nvmrc`, `engines`, `ops/server-setup.sh`.
- Migration 1 is `apps/deploy/drizzle/0033_soroi_identity.sql` and `0034_oauth_server.sql`: drops user FKs and `workspace_member`, adds `oauth_client`, `oauth_authorization`, `oauth_token`. `mcp_grant.oauth_client_id` has no FK until migration 2, because grants exist before the import copies their clients. The better-auth tables stay (`legacy-auth-schema.ts`).
- `pnpm identity:import [--owner e] [--apply]` (`scripts/ops/import-soroi-identity.ts`): dry run by default; creates or matches Soroi users by e-mail, Soroi workspaces with the Deploy ids (owner = `--owner`), remaps every user column and jsonb actor, copies OAuth clients and live tokens. Db-tested.

## Left for the switch
- Identity DB role for Deploy: select on `auth.users`, `auth.workspaces`, `auth.members`, `auth.sessions`, `auth.api_tokens`, and update on `auth.sessions` (session reads refresh last seen and the sliding expiry).
- Deploy drops the Set-Cookie of a sliding-expiry refresh; Account renews the cookie when visited. Watch for early logouts.
- Account needs a Google client for the superadmin's Google session; passwords do not move (better-auth hashes are not imported).
- Migrations: production is at `0033_app_pending_image` (`0032_vite_cve_fixes` is a one-row data fix Deploy does not need). Rule: copy each production migration verbatim with its `when`, and keep Deploy's own migrations dated after production's latest. Drizzle runs only migrations whose `when` is later than the newest `created_at` in `drizzle.__drizzle_migrations`; it never checks hashes. So `0032_app_pending_image` (production's `0033`) is skipped on production and runs on new databases, and `0033_soroi_identity` ("migration 1" above) and `0034_oauth_server` run on production at the switch. Every new production migration before the switch needs the same copy and re-dating.
- Local `soroi_deploy` databases that already ran the identity migrations with their old dates must be dropped and recreated.
- Account migrates the identity database first (auth migrations 2 and 3: `sessions.provider_email`, OAuth tables). Deploy reads `provider_email`, so it needs Account to have started once.
- The OAuth consent page needs Deploy enabled for the active workspace, even when the agent is for another enabled workspace.

## Still open
- Where does the identity database live relative to the Dokkr server (avoid Dokkr needing Account to recover itself)?
