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
Rehearsed on a copy of production's database on 2026-12-02 (see "Rehearsal" below). Deploy is down from step 5 to step 9. Apps, Caddy and the host agents keep running.

Run it with `apps/deploy/ops/mvp/switch.sh`, as root on dokkr-server from `/root/soroi/apps/deploy`, one phase at a time; each phase checks its own preconditions and results and has `--dry-run`. First check out the release commit by hand (`git -C /root/soroi fetch origin && git -C /root/soroi checkout --detach <sha>`), because the script runs from that checkout. Order: `preflight <sha> <sha256>`, `prepare <sha> <sha256>`, `site`, `stop`, `dump`, `migrate`, `import`, `import --apply`, `roles`, `start`, then `check` until every line is ok. Rollback: `ops/mvp/switch-rollback.sh`. The steps below stay as the explanation. The script differs from them in three places: it dumps after `stop` (step 2), it writes `local-sites.json` before `start` (step 9) and its rollback drops the new tables before the restore.
1. Freeze (no running plan or build), avoid 01:00–02:00 UTC backups. Push nothing to repos with deploy on push: GitHub webhooks are lost while Deploy is down.
2. `pg_dump -Fc` dokkr and Account's database (it is a Dokkr shared database on dokkr-server, so dump it through the `dokkr-postgres` container). Dump after step 5: the old Dokkr writes until it stops (heartbeats, metrics, audit), and a rollback loses what came after the dump.
3. Clone the monorepo into a new folder; old `/root/dokkr` stays untouched. Copy `/root/dokkr/.env` to `apps/deploy/.env` and set, before any build:
   `BASE_URL=https://deploy.soroi.dev`, `SOROI_DOMAIN=soroi.dev`, `VITE_SOROI_DOMAIN=soroi.dev` (baked into the browser build: without it the top bar links go to soroi.localhost), `VITE_APP_ENV=production`, `AUTH_SECRET` of at least 32 characters (Dokkr allowed 16), and `IDENTITY_DATABASE_URL` with Account's own database role for now (step 6). `GOOGLE_*` and `GITHUB_CLIENT_*` are no longer read.
4. Build without downtime. `ops/mvp/deploy.sh` builds `@soroi/auth` (its `dist/` is not in git) and installs `packages/suite` and `packages/ui` first. A vite build needs about 1–3 GB, so the release is built on GitHub by `.github/workflows/deploy-release.yml` (with `APP_ENV=production VITE_APP_ENV=production VITE_SOROI_DOMAIN=soroi.dev`): `gh workflow run deploy-release -R soroistack/soroi -f upload=true`. It only copies the tar to `/root/soroi-deploy-release-<sha>.tgz` and prints its sha256; check it with `sha256sum`. Check out that same `<sha>` in the new clone (the script compares it with `.output-next/COMMIT`) and pass `DOKKR_PREBUILT=/root/soroi-deploy-release-<sha>.tgz`. Do not let the script start the app yet: run its install and build lines by hand, or stop before `pm2 startOrReload`. Put Node 24.22.3 on the server first (`nvm install 24.22.3`).
5. `pm2 stop dokkr`.
6. In `apps/deploy`: `pnpm db:migrate`. It must apply exactly `0033_soroi_identity`, `0034_oauth_server`, `0035_ci_deploy_token`, `0036_offsite_data_copy` and `0037_app_database_access` (journal 34 → 39 rows; checked through `0036` on the 2026-12-01 dump; `0037` only creates `app_database_access`). Then `pnpm identity:import` (dry run), then `pnpm identity:import --apply`. The import writes `auth.users`, `auth.workspaces` and `auth.members`, so it needs Account's own role. `identity:import` loads `.env` with override, so a shell variable does not replace it: edit `.env`.
7. Run `ops/launch/roles.sql` in Account's database with a new `deploy_password` (the script sends it on stdin with `\set`, not with `-v`, so it is not in `ps` or the shell history), then set `IDENTITY_DATABASE_URL=postgres://soroi_deploy:…@127.0.0.1:15432/<account database>`.
8. `pm2 delete dokkr`, then `DOKKR_NODE=$(nvm which 24.22.3) pm2 start ops/mvp/pm2.config.cjs --only dokkr` from the new `apps/deploy`, and `pm2 save`. Do not reload the old `dokkr` process: it was started from `/root/dokkr` with Node 22, and `@soroi/auth` needs Node 24.7+.
9. Add deploy.soroi.dev to `/etc/dokkr/local-sites.json` (port 3009), keep dokkr.kaarel.dev. Do it before step 8: the agent reads the file only when it starts or deploys an app, and it restarts by itself right after step 8 (new binary). Written later, it waits for the next agent restart (`systemctl restart dokkr-agent` on dokkr-server only). Check `/api/health`, then sign in at https://deploy.soroi.dev with Google. The owner's active Soroi workspace must be "Kaarel's workspace" (d11067b3-…): another one shows `/not-enabled`, none sends you to Account's `/welcome`. Superadmin needs the Google sign-in.
   The new host agent speaks host protocol 8 (7: locked copies of app folders; 8: app roles in another app's database). Dokkr holds every host command, deploys included, until an agent reports 8; each agent fetches the new binary on its next poll and restarts. Check `select host_protocol from app_server` shows 8 for both servers before the first deploy.
   Not tonight: `pnpm apps:own-networks --apply` queues a restart deployment of every live app, Rehviekspress included.
   Before the first deploy of a Soroi app other than Account, adopt the roles that `roles.sql` made by hand (`docs/launch.md`, "After the switch to Soroi Deploy"). Since per-app networks, a deploy gives an app Postgres only when Deploy knows it uses a database, so an app without its role adopted loses Postgres at its next deploy.
10. Reconnect every MCP agent to Soroi MCP in Account: `claude mcp remove dokkr` (or `soroi-deploy`), then `claude mcp add --transport http --scope user soroi https://account.soroi.dev/mcp`, and allow Deploy for the workspace at https://account.soroi.dev/agents. Deploy has no OAuth server any more: its `/mcp` accepts only Account's relay token, so Deploy's and Account's `AUTH_SECRET` must be the same value. Old tokens and grants do not carry over.
11. Point the GitHub App URLs at deploy.soroi.dev; keep agent/webhook/deploy paths on dokkr.kaarel.dev.
12. Move the deploy workflow to the monorepo (root `.github/workflows`, path filter `apps/deploy/**`, build on GitHub with `DOKKR_PREBUILT`), remove the old repo's `HOST` secret. Add `deploy` to `liveApps` (`packages/suite/src/apps.ts`) and deploy the live apps again.
13. After 1–2 quiet weeks, migration 2 drops the better-auth tables.

Rollback until migration 2 (`ops/mvp/switch-rollback.sh`): `pm2 delete dokkr`, then, in one transaction, `drop table oauth_authorization, oauth_token, oauth_client, ci_deploy_token, offsite_data_copy, app_database_access` and the restore of the dump (`pg_restore --clean --if-exists --no-owner`). Drop them before the restore, not after: `ci_deploy_token`, `offsite_data_copy` and `app_database_access` reference `workspace`, `app`, `app_server`, `agent_command`, `app_postgres` and `app_database`, so `--clean` cannot drop those six tables while they exist. Tested on a local copy: restore first gave 27 errors, left those six tables with the migrated data and kept `app_database_access`, so a second switch would fail on `create table`. Start the old build from `/root/dokkr` on Node 22, revert the GitHub App URLs. The Soroi user, workspace and membership that the import made can stay: a second import finds them and keeps the same ids.

## Rehearsal (2026-12-02, copy of the 2026-12-01 22:01 UTC dump)
- Migrations: drizzle applied only `0033_soroi_identity` and `0034_oauth_server`; hashes of `0000`–`0032` match production; the migrated schema equals a fresh database's. 0.7 s.
- Import (into a fresh Account database, and into one where the owner already exists, verified, with a second workspace): 1 person, 1 workspace, 1,052 rows remapped (audit 686, operation actor 232, deployments 81, approvals 29+2, app moves 5, reveals 8, grants 3, stock waits 3, git connections 2, vulnerability visit 1), 2 OAuth clients, 74 tokens. No old user id is left in any column. A second run changes nothing.
- Data after the switch equals before: 1 workspace, 29 app rows (26 not deleted), 2 app servers, 10 cloud resources, 28 domains, 131 deployments, 233 plans (29 approved, 2 rejected, 1 pending), 3 MCP grants (2 active), 8 app databases. Audit has one more event (`workspace:enable`).
- Deploy ran offline with throwaway keys and the `soroi_deploy` role: pages, approvals, audit names and MCP tools work. Hetzner prices fail because the token does not decrypt with other keys; with production keys they work.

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
- Identity DB role for Deploy: `soroi_deploy` in `ops/launch/roles.sql`. Account's release grants it the same rights as the other readers. It needs no `auth.api_tokens`.
- Account needs a Google client for the superadmin's Google session; passwords do not move (better-auth hashes are not imported).
- Migrations: production is at `0033_app_pending_image` (`0032_vite_cve_fixes` is a one-row data fix Deploy does not need). Rule: copy each production migration verbatim with its `when`, and keep Deploy's own migrations dated after production's latest. Drizzle runs only migrations whose `when` is later than the newest `created_at` in `drizzle.__drizzle_migrations`; it never checks hashes. So `0032_app_pending_image` (production's `0033`) is skipped on production and runs on new databases, and `0033_soroi_identity` ("migration 1" above) and `0034_oauth_server` run on production at the switch. Every new production migration before the switch needs the same copy and re-dating.
- Local `soroi_deploy` databases that already ran the identity migrations with their old dates must be dropped and recreated.
- Account migrates the identity database first (auth migrations 2 and 3: `sessions.provider_email`, OAuth tables). Deploy reads `provider_email`, so it needs Account to have started once.
- Since Soroi MCP (2026-12-02) Deploy has no OAuth server, consent page or Agents page; agents connect at account.soroi.dev/mcp. The `oauth_*` and `mcp_grant` tables stay until this switch's identity import has run; only `mcp.agentNames` still reads `mcp_grant` (names of old plans).

## Still open
- Where does the identity database live relative to the Dokkr server (avoid Dokkr needing Account to recover itself)?
