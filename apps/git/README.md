# PlainGit

Minimal Git hosting with a keyboard-first UI. One binary, one data folder.

## Install

PlainGit is one file, `plaingit`, for Linux on x86_64 or arm64. It needs only `git` 2.40 or newer on the host. The install script picks the build for the machine from the latest GitHub release, checks its SHA-256 checksum and puts it in `/usr/local/bin` (or `~/.local/bin` when that is not writable):

```sh
curl -fsSL https://raw.githubusercontent.com/kaareloun/plaingit/main/install.sh | sh
plaingit serve --data ./data --url http://localhost:3000
```

`sh -s pgit` installs the `pgit` CLI instead (Linux and macOS, x86_64 and arm64). `PLAINGIT_VERSION=v0.2.0` installs a given release, and `PLAINGIT_INSTALL_DIR` picks the folder. The release page also has every binary and `SHA256SUMS` for a manual download.

The repository is private for now, so anonymous downloads fail. Until it is public, the script falls back to the GitHub CLI when `gh` is installed and logged in (`gh auth login`), and the script itself comes from the API:

```sh
gh api repos/kaareloun/plaingit/contents/install.sh -H "Accept: application/vnd.github.raw" | sh
```

A running instance also offers its own binary, and its landing page shows the same steps:

```sh
curl -fLo plaingit https://HOST/download/plaingit && chmod +x plaingit
```

Open http://localhost:3000. The first account you create becomes the admin. After that, signup is closed unless you start with `--open-signup`. An admin adds people from the command line:

```sh
plaingit user create --data ./data --username mari --email mari@example.com --password 'a-long-password'
```

Make an access token for a user the same way, for scripts and CI that start without a browser. It prints only the token:

```sh
plaingit token create --data ./data --username mari --name ci
```

On its first start, `plaingit` unpacks the web app it carries to `<data>/web` and runs it on a local port, so the data folder must allow running programs (not `noexec`). The two processes use about 80 MB at idle.

### Docker

Every release also pushes a multi-arch image (amd64 and arm64) to `ghcr.io/kaareloun/plaingit`, tagged with the version (`:v0.2.0`) and `:latest`. While the repository is private, run `docker login ghcr.io` first with a GitHub token that has `read:packages`.

```sh
docker run -d --name plaingit -p 3000:3000 -p 2222:2222 -v plaingit-data:/data ghcr.io/kaareloun/plaingit:latest
```

`docker compose up -d` in this repository runs the same image (`PLAINGIT_VERSION=v0.2.0` pins a tag), with the data in `./data`, which the container user must be able to write. `docker compose up -d --build` builds the image from the checkout instead. [deploy/](deploy/README.md) has a setup for a hosted instance with Postgres behind a reverse proxy.

## Database

SQLite in the data folder (`plaingit.sqlite`) is the default. To use Postgres, for the hosted version or a server that already runs one, create an empty database and start with `--database-url postgres://user:password@host:5432/plaingit`. PlainGit creates and updates its tables on start. Pass the same `--database-url` to `user create` and `token create`. Repositories, job logs and keys stay in the data folder with either database. Nothing moves data from one database to the other.

With Docker Compose, `PLAINGIT_DATABASE_URL=postgres://plaingit:plaingit@postgres:5432/plaingit docker compose --profile postgres up -d` also starts a Postgres container, with its data in `./postgres`.

## Flags

| Flag | Env | Default | |
| --- | --- | --- | --- |
| `--data` | `PLAINGIT_DATA` | `./data` | Repos, job logs, SSH host key, the SQLite database and the unpacked web app |
| `--database-url` | `PLAINGIT_DATABASE_URL` | SQLite in `--data` | `postgres://...` uses Postgres |
| `--http` | `PLAINGIT_HTTP` | `:3000` | HTTP listen address |
| `--ssh` | `PLAINGIT_SSH` | `:2222` | SSH listen address, empty turns SSH off |
| `--url` | `PLAINGIT_URL` | `http://localhost:3000` | Public URL, used in clone URLs |
| `--ssh-port` | | listen port | SSH port in clone URLs, when a proxy maps it |
| `--open-signup` | `PLAINGIT_OPEN_SIGNUP=1` | off | Let anyone sign up |
| `--name` | `PLAINGIT_NAME` | `Soroi Git` | Instance name in the title |
| `--source-url` | `PLAINGIT_SOURCE_URL` | | Git URL of the source. The landing page then shows a Docker setup |
| `--mirror-interval` | | `10m` | How often mirrors and linked repos fetch from their source |
| `--google-client-id`, `--google-client-secret` | `PLAINGIT_GOOGLE_CLIENT_ID`, `..._SECRET` | off | Turns on Continue with Google |
| `--proton-client-id`, `--proton-client-secret` | `PLAINGIT_PROTON_CLIENT_ID`, `..._SECRET` | off | Turns on Continue with Proton (through SimpleLogin) |
| `--oidc-issuer` | `PLAINGIT_OIDC_ISSUER` | off | Your own OIDC provider URL. Turns on its login button |
| `--oidc-client-id` | `PLAINGIT_OIDC_CLIENT_ID` | | OIDC client ID |
| `--oidc-client-secret` | `PLAINGIT_OIDC_CLIENT_SECRET` | | OIDC client secret |
| `--oidc-name` | `PLAINGIT_OIDC_NAME` | `SSO` | Provider name on the login button |
| `--github-api-url` | `PLAINGIT_GITHUB_API_URL` | `https://api.github.com` | GitHub API address for the GitHub integration. With another address (GitHub Enterprise), git and web pages are on that address's host |
| `--pgit-binary` | `PLAINGIT_PGIT_BINARY` | a `pgit` file next to the server | `pgit` binary offered at `/download/pgit` |
| `--dev-web` | `PLAINGIT_DEV_WEB` | off | Development only: run the web app from this source folder with Vite and hot reload |

Imports, mirrors, integrations and OIDC use the system CA certificates. For a server with a private CA, like an in-house GitLab, set `SSL_CERT_FILE` (read by the server) and `GIT_SSL_CAINFO` (passed on to git) to a PEM file.

## Merge requests

Push a branch, then open a merge request from the Merge requests tab or the Branches page. Reviewers comment on lines in the Changes tab (hover a line number and press `+`), approve, and merge. A merge makes a merge commit on the target branch, or one squashed commit when you tick "Squash commits into one".

To see what differs between any two branches, tags or commits, open `/<owner>/<repo>/compare/<base>...<head>`, or Compare on the Branches page. Three dots show what head added since the two split, like a merge request. Two dots show the direct difference. If you merge on the command line and push, the merge request becomes merged by itself.

## Workspaces

Every repository lives in a workspace. You start with your personal workspace, your username, and can create team workspaces for others to join: New workspace in the workspace switcher next to the logo, or `pgit workspace create sunly`. A team repository looks like `sunly/api`. Members can create repositories in the workspace and push to all of them. Owners also manage members, runners and settings. A workspace always keeps at least one owner, and only an empty one can be deleted.

## Pipelines and runners

Add `.plaingit-ci.yml` to the root of a repository, in GitLab CI style:

```yaml
stages: [build, test]
default:
  image: node:22
build:
  stage: build
  script: npm ci
test:
  stage: test
  script:
    - npm test
```

Every push starts a pipeline. Jobs of one stage run in parallel, and the next stage starts when they all pass. The Pipelines tab shows every run with live logs, and each job also shows as a check named `ci/<job>` on its commit and merge requests. [docs/api-v1.md](docs/api-v1.md#pipeline-file) lists every key.

Jobs run on runners. A runner belongs to the person who added it, and builds the projects they pick: all their projects (new ones included), or selected ones. An admin can also let a runner build every project on the instance; the hosted version runs those for everyone. Settings, Runners shows which runners are online, how many job slots are in use right now, which jobs they run and how many jobs wait.

A runner is the `pgit` binary on any machine with Docker. It only makes outbound HTTPS requests, so it needs no open ports. Copy the commands from Settings, Runners, then on the runner machine:

```sh
pgit runner register --url https://git.example.com --token pgrt_...
sudo pgit runner install-service
sudo systemctl enable --now pgit-runner
```

[docs/runner-protocol.md](docs/runner-protocol.md) describes how runners talk to the server.

## CLI and MCP

`pgit` is also the command-line tool, like `gh`. A server offers it for download at `/download/pgit` when a `pgit` binary sits next to the server binary, or with `--pgit-binary`: `pgit login`, `pgit mr create`, `pgit pipeline list`, `pgit job log 12 --follow`. See [crates/pgit/README.md](crates/pgit/README.md).

The server has an MCP endpoint at `/mcp`, so AI agents can read code, open and merge merge requests, and read pipeline logs. Settings, CLI and MCP makes a token and shows the ready commands. For example in Claude Code:

```sh
claude mcp add --transport http plaingit https://git.example.com/mcp --header "Authorization: Bearer pgt_..."
```

Both use [API v1](docs/api-v1.md), which you can also call yourself with an access token.

## CI: webhooks and the Checks API

Already have a CI? Connect it instead of, or next to, pipelines:

1. In the repo settings, add a webhook that points at your CI (Woodpecker, Buildkite, Jenkins and so on). Pushes and merge request changes send a JSON POST. With a secret, `X-Hub-Signature-256` carries `sha256=` and the HMAC-SHA256 of the body, like GitHub.
2. The CI reports results back with an access token (Settings, Access tokens) of a user with write access:

```sh
curl -X POST https://git.example.com/api/v1/repos/OWNER/REPO/statuses/FULL_COMMIT_SHA \
  -H "Authorization: Bearer pgt_..." -H "Content-Type: application/json" \
  -d '{"state":"success","context":"ci/test","description":"42 tests passed","target_url":"https://ci.example.com/run/1"}'
```

`state` is `pending`, `success`, `failure` or `error`. One result is kept per `context` and commit. Results show as a check or a cross on commits and merge requests. `GET` on the same URL returns them.

## Import and mirror

New repository, then Import from URL, copies all branches and tags from any https Git URL, for example GitHub. Add a token for a private source. With "Keep it as a mirror", the repo fetches from the source every `--mirror-interval`, refuses pushes, and sends the usual push webhooks for new commits.

## Log in with Google, Proton or your own SSO

- Google: create an OAuth client (Web application) in Google Cloud, with the redirect URL `https://YOUR-HOST/api/auth/oauth2/callback/google`, then start with `--google-client-id` and `--google-client-secret`.
- Proton: Proton has no login for other apps yet, but its SimpleLogin service does, and SimpleLogin users sign in with their Proton account. Create an app at app.simplelogin.io (Developer), with the redirect URL `https://YOUR-HOST/api/auth/oauth2/callback/proton`, then start with `--proton-client-id` and `--proton-client-secret`.
- Your own SSO (Keycloak, Authentik and so on): register `https://YOUR-HOST/api/auth/oauth2/callback/sso`, then start with `--oidc-issuer`, `--oidc-client-id` and `--oidc-client-secret`. Your SSO decides who may log in, so its users get an account on first login even with closed sign-up.

Google and Proton follow the sign-up setting: with closed sign-up, only people who already have an account (matched by verified email) can use them. A user whose verified email matches an existing account logs in to that account.

## GitHub and GitLab

Settings, Integrations connects your GitHub account and any number of GitLab servers with a personal access token. New repository, Import then lists their repositories to pick from, and links, copies or mirrors the one you pick. You can still import any https Git URL with its own token.

### Linked repositories

A linked repository keeps its code on GitHub or GitLab, for example a client's repository that an agency works on. PlainGit keeps a copy for browsing (files, commits, graph, compare, blame, ⌘K) and passes the work through to the original:

- **Reads.** Before git reads or pushes over HTTP or SSH, a copy older than 15 seconds fetches from the original first. All linked repos also fetch every `--mirror-interval`, and Sync now on the repo page fetches at once.
- **Pushes.** A push to PlainGit goes to the original first, all refs at once. PlainGit takes the push only when the original did. When the original refuses (a protected branch, someone pushed there in between), the push fails with the original's message and nothing changes in PlainGit.
- **Merge requests** are the original's pull requests (GitHub) or merge requests (GitLab), shown as "GitHub PR #12" or "GitLab !12" with a link to the original. You can open one from a pushed branch, comment, approve, close, reopen, and merge with a merge commit or squashed, and delete the source branch. Commits and Files changed come from PlainGit's copy. Line comments made on the original show in Files changed, but are read only here.
- **Collaborators on GitHub** or **Members on GitLab** in the repo's Settings list the original's people by their GitHub or GitLab username, with their role, and let a repo admin add, change and remove them. They are accounts on the provider, separate from PlainGit's own Collaborators.

PlainGit acts on the original with your own connected account for that server when you have one, so the provider shows you and applies your permissions. Otherwise it uses the account of the person who linked the repo; a comment then names you. PlainGit's own permissions still apply first: a read-only collaborator cannot push or merge. Tokens stay on the server. They never reach the browser, the repo's git config, its hooks, logs or URLs, and only go to the account's own host over https.

## Backup

Stop the server and copy the data folder. With Postgres, also dump the database (`pg_dump`).

## Develop

Needs Node 22, pnpm 10, Bun 1.4, Rust (cargo) and git.

```sh
pnpm install
pnpm build                       # the web app, then target/release/plaingit
./target/release/plaingit serve --data ./data --open-signup
```

For work on the UI, run gitd with `--dev-web apps/web`: it runs Vite under Bun in that folder instead of the embedded build, on the same local port and env, so hot reload works behind the real git transport. `cargo run -p gitd -- serve --data ./data --dev-web apps/web` needs no web build first.

Checks, all from the root:

```sh
pnpm typecheck && pnpm lint && pnpm format && pnpm test
cargo test --workspace && cargo clippy --workspace -- -D warnings
pnpm test:acceptance             # builds the binary, then the black-box suite
```

`tests/acceptance` drives a running server through git, API v1, the runner protocol, MCP, webhooks, `pgit` and the browser. `PLAINGIT_TEST_DATABASE_URL_BASE=postgres://user@host:5432` runs it on Postgres, with a new database per server. See [tests/acceptance/README.md](tests/acceptance/README.md).

CI (`.github/workflows/ci.yml`) runs these checks on every pull request and push to `main`, and the acceptance suite on SQLite and on Postgres. To release, push a tag: `git tag v0.2.0 && git push origin v0.2.0`. `.github/workflows/release.yml` then builds `plaingit` for Linux x86_64 and arm64, `pgit` for Linux and macOS, attaches them with `SHA256SUMS` to a GitHub release, and pushes the Docker image. A tag with a `-` (like `v0.2.0-rc.1`) makes a pre-release and does not move `latest`.

Schema changes: edit a feature's `server/schema.ts`, then `pnpm --filter plaingit-web db:generate <name>` writes a migration for SQLite and one for Postgres. A unit test checks that both dialects have the same tables.

The code has two parts, which [docs/rewrite-plan.md](docs/rewrite-plan.md) describes in detail:

- `crates/gitd` (Rust) is the `plaingit` binary and the front door. It serves git over smart HTTP and SSH, streams packs from system `git`, serves the binary downloads, and proxies every other request to the web app, which it carries inside and runs on a local port. It never opens the database: it asks the web app at `/internal/git/*` with a secret made on each start.
- `apps/web` (TypeScript, TanStack Start on Bun) is everything else: the UI, accounts, API v1, MCP, merge requests, pipelines and the runner protocol, webhooks, mirrors and integrations. It owns the database through Drizzle. Code is grouped by feature in `src/features/<feature>`, with `server/` for services, schema and the tRPC router, and `components/` for React.
- `crates/pgit` (Rust) is the CLI and the CI runner.

## Keyboard

`⌘K` (or `Ctrl+K`) opens the command palette. It is the only shortcut. Type to find:

- repositories, settings and commands, such as merge requests, pipelines or the clone URLs
- files and branches or tags of the repository you are in. Switching branch keeps the file you are on.
- code: choose "Search code for ..." to list matching lines, then open one at that line
- a line: `:42` or `line 42` on a file page

In a comment box, `⌘Enter` sends.
