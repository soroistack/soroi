# Soroi Git on the central login (plan, 2026-11-28)

Recommended: a hidden **suite mode**. Self-hosting keeps PlainGit's own login unchanged.

## Status (2026-11-28)
Option A is built in `apps/git` (uncommitted, branch `suite-first-pass`). Steps 1–7 are done; step 8 (cloud deploy) is not. `apps/git/AGENTS.md` describes the env, the rules and the local setup.

Decided:
- No personal namespaces in the cloud. Every repo belongs to a Soroi workspace; the switcher shows only Soroi workspaces, and new repos without a namespace go to the first one.
- Memberships come from raw SQL on `auth.members` / `auth.workspaces` / `auth.users` (read only). `@soroi/auth` is unchanged.
- The sync copies all members of the person's workspaces, not only the person, so member lists are complete. Tokens and SSH keys sync on every call; page loads every 30 s.
- Soroi admins and owners are Git owners. `SOROI_GIT_ADMINS` (e-mails) gives instance admin.

Still open: hosted PlainGit data migration (no hosted data is touched yet), and moving the membership SQL into `@soroi/auth`.

## How it works
- Suite mode turns on when `SOROI_AUTH_DATABASE_URL` is set. `SOROI_*` variables pass through gitd untouched, so Rust needs no change and `--help` does not show them.
- Sessions come from `@soroi/auth` (read-only, cookie `soroi`, like `apps/monitor/src/platform/auth.ts`).
- The local `user` table stays as a copy of Soroi users (id = Soroi uuid), upserted on each request, so every existing join and foreign key keeps working. Data may sit in SQLite, so a live join to `auth.users` is not possible.
- Each Soroi workspace becomes an `org` namespace (`namespaces.soroiWorkspaceId`). `org_members` is a copy of `auth.members` (owner/admin -> owner, member -> member), synced per user on web requests and git authorize.
- Git over HTTPS takes `pgt_` tokens only in suite mode (no passwords). SSH keys and `pgj_` job tokens stay local, keyed by the Soroi uuid.
- Create workspace, members and delete link to Soroi Account in suite mode.
- The 154 acceptance tests keep running in the default mode. Add a small suite-mode acceptance file.

## Steps
1. `@soroi/auth` link, `SOROI_*` env and a `suiteMode` constant (`apps/web/src/platform/env-schema.ts`).
2. `features/accounts/server/soroi.ts`: `createAuth` (bunSql), `ensureLocalUser`, `syncMemberships` (30 s cache).
3. `namespaces.soroiWorkspaceId` + `pnpm db:generate` (sqlite and pg).
4. Branch `viewerFromHeaders`, `checkPassword`, `createUser`, `requireViewer`, logout, login/signup/OIDC routes and the `user create` CLI on suite mode.
5. `features/git-access/server/service.ts`: sync memberships after a token or key resolves; refuse passwords with a clear message.
6. Workspace service and UI: refuse changes on Soroi-linked namespaces, link to Account.
7. Suite-mode acceptance tests; the existing 154 must still pass on SQLite and Postgres.
8. Cloud: `plaingit serve --database-url postgres://…/git --url https://git.soroi.dev` + `SOROI_*`.

Effort: M (3–4 days). Rejected: Soroi Account as an OIDC provider (L, separate sessions), a mapping table with two session systems (M, sessions drift).

## Open decisions
- Keep personal `user/<handle>` namespaces in the cloud, or only workspace repos?
- Any hosted PlainGit data to migrate (match users by e-mail, rewrite ids, create workspaces)?
- Add `memberships(userId)` to `@soroi/auth` instead of raw SQL on `auth.*`?
