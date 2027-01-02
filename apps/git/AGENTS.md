# AGENTS.md

Rules the code does not show. README.md is for self-hosters and developers; this file adds what only Soroi needs.

## Before you finish

From `apps/web`: `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. From the root: `pnpm test:acceptance` (it builds the Rust binary; run it with `nice`). Schema changes ship `pnpm --filter plaingit-web db:generate <name>` output for both dialects. Ask before every commit.

## Suite mode (hosted Soroi Git)

Hidden from self-hosters: no flag, no `--help` line, no README section. `SOROI_AUTH_DATABASE_URL` turns it on. gitd passes `SOROI_*` through to the web app untouched, so it needs no Rust change.

| Env | |
| --- | --- |
| `SOROI_AUTH_DATABASE_URL` | The suite's identity Postgres (schema `auth`, owned and migrated by Soroi Account). Git only reads it, and calls `auth.queue_access_notice` so Account e-mails the person about a new token, SSH key or runner. |
| `SOROI_AUTH_SECRET` | The suite's `AUTH_SECRET`, the same value as Soroi Account's. Sessions do not depend on it, but `/mcp` checks Account's relay tokens with it. |
| `SOROI_DOMAIN` | Cookie domain and account links. Default `soroi.localhost`. |
| `SOROI_GIT_ADMINS` | Comma-separated e-mails that get instance admin. |

What changes in suite mode:

- Soroi Account signs people in: the shared `soroi` cookie through `@soroi/auth` (`features/accounts/server/soroi.ts`). `/login`, `/signup` and `/` for visitors redirect to Account; a person without a workspace goes to Account's `/welcome`. Logout ends the shared session. Local login, sign-up, OIDC and `plaingit user create` are off.
- The local `user` table is a copy of Soroi users (id = Soroi uuid). Git's own data can sit in SQLite, so nothing joins `auth.*` live.
- No personal namespaces. Each Soroi workspace is one `org` namespace (`namespaces.soroi_workspace_id`); its slug is made once from the name and never changes, a rename in Account only changes the display name. `org_members` is a copy of `auth.members` (owner and admin become owner).
- `syncSoroiUser` copies the person and all members of their workspaces, and drops workspaces they left. Page loads sync at most every 30 seconds; tokens, SSH keys and MCP calls sync on every call, so leaving a workspace removes push access at once.
- Workspace create, members, rename and delete are refused here and link to Account.
- Git over HTTPS takes `pgt_` tokens only; a password gets a 403 with the reason. SSH keys and `pgj_` job tokens work as in the default mode.
- MCP: agents connect to the one Soroi MCP in Account (`account.soroi.dev/mcp`). Account forwards `git_*` tools to `/mcp` with a relay token (`@soroi/mcp`); `/mcp` takes nothing else, and never a `pgt_` token. The tools run API v1 in-process as the relay's person (`handleApiV1AsViewer`), so API v1 and git never see the relay token. Each call works only in the workspace of the relay token: `list_repos` shows its repos, and a repo of another workspace is refused. Read access lists and runs only GET tools. Settings, CLI links to Account's AI agents page instead of MCP setup.
- A new access token or SSH key and the runner registration token need a sign-in in the last 15 minutes (`recentSignInProcedure`, and `recentSignIn` on API v1 routes for the session cookie). Else the page links to Account's `/reauth`. A `pgt_` token on API v1 needs no new sign-in.
- Webhooks, imports, mirrors, linked repos and provider calls refuse private addresses and connect to the address that was checked (`platform/pinned-address.ts`). git follows no redirects itself: `openRemote` follows and checks them first. A `SOROI_DOMAIN` that ends with `localhost` turns this off, so local development can use this machine.
- Without suite mode `/mcp` answers 404: self-hosted PlainGit has no MCP.

The default mode must behave exactly as before: every suite branch checks `suiteMode` (`platform/env.ts`) on the server, or `suite` from the root route context in the browser.

### Run it locally

Needs Soroi Account at http://account.soroi.localhost:3075 with its seed (see `apps/account/README.md`), and `createdb soroi_git` for Git's own data. Put the env in `apps/git/.env.suite.local` (gitignored):

```sh
SOROI_AUTH_DATABASE_URL=postgres://localhost:5432/soroi
SOROI_AUTH_SECRET=<openssl rand -base64 32>
SOROI_DOMAIN=soroi.localhost
SOROI_GIT_ADMINS=mari@soroi.test
```

Then, from `apps/git` after `pnpm build`:

```sh
set -a; . ./.env.suite.local; set +a
./target/release/plaingit serve --data .data/suite --http 127.0.0.1:3005 --ssh 127.0.0.1:2225 \
  --url http://git.soroi.localhost:3005 --database-url postgres://localhost:5432/soroi_git
```

Add `--dev-web apps/web` for hot reload. Open http://git.soroi.localhost:3005 and sign in as `jaan@soroi.test` / `soroi-demo-2026`.

### Tests

`tests/acceptance/tests/suite-mode.test.ts` runs the binary in suite mode against `SOROI_TEST_AUTH_DATABASE_URL` (default `postgres://localhost:5432/soroi_git_test`, created and migrated on the fly). It skips with a warning when that Postgres does not answer. It needs Node 24 (`fnm exec --using=24 pnpm test:acceptance`), like `@soroi/auth`.
