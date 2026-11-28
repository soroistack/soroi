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

## Open decisions
- Approve/reject plans: owner and admin only, or any member?
- Require 2FA in production (moves TSC-308 to Soroi Account)?
- Where does the identity database live relative to the Dokkr server (avoid Dokkr needing Account to recover itself)?
