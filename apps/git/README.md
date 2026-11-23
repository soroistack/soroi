# PlainGit

Minimal Git hosting with a keyboard-first UI. One binary, one data folder.

## Run it

Needs `git` 2.40 or newer on the host.

```sh
make build
./bin/plaingit serve --data ./data --url http://localhost:3000
```

Open http://localhost:3000. The first account you create becomes the admin. After that, signup is closed unless you start with `--open-signup`. An admin adds people from the command line:

```sh
./bin/plaingit user create --data ./data --username mari --email mari@example.com --password 'a-long-password'
```

Make an access token for a user the same way, for scripts and CI that start without a browser. It prints only the token:

```sh
./bin/plaingit token create --data ./data --username mari --name ci
```

Or download the binary from any running instance: `curl -fLo plaingit https://HOST/download/plaingit`. The landing page that logged-out visitors see shows these steps.

With Docker: `docker compose up -d`. The data lives in `./data`, which the container user must be able to write.

## Flags

| Flag | Env | Default | |
| --- | --- | --- | --- |
| `--data` | `PLAINGIT_DATA` | `./data` | Database, repos and SSH host key |
| `--http` | `PLAINGIT_HTTP` | `:3000` | HTTP listen address |
| `--ssh` | `PLAINGIT_SSH` | `:2222` | SSH listen address, empty turns SSH off |
| `--url` | `PLAINGIT_URL` | `http://localhost:3000` | Public URL, used in clone URLs |
| `--ssh-port` | | listen port | SSH port in clone URLs, when a proxy maps it |
| `--open-signup` | `PLAINGIT_OPEN_SIGNUP=1` | off | Let anyone sign up |
| `--name` | `PLAINGIT_NAME` | `PlainGit` | Instance name in the title |
| `--source-url` | `PLAINGIT_SOURCE_URL` | | Git URL of the source. The landing page then shows a Docker setup |
| `--mirror-interval` | | `10m` | How often mirrors fetch from their source |
| `--google-client-id`, `--google-client-secret` | `PLAINGIT_GOOGLE_CLIENT_ID`, `..._SECRET` | off | Turns on Continue with Google |
| `--proton-client-id`, `--proton-client-secret` | `PLAINGIT_PROTON_CLIENT_ID`, `..._SECRET` | off | Turns on Continue with Proton (through SimpleLogin) |
| `--oidc-issuer` | `PLAINGIT_OIDC_ISSUER` | off | Your own OIDC provider URL. Turns on its login button |
| `--oidc-client-id` | `PLAINGIT_OIDC_CLIENT_ID` | | OIDC client ID |
| `--oidc-client-secret` | `PLAINGIT_OIDC_CLIENT_SECRET` | | OIDC client secret |
| `--oidc-name` | `PLAINGIT_OIDC_NAME` | `SSO` | Provider name on the login button |
| `--github-api-url` | `PLAINGIT_GITHUB_API_URL` | `https://api.github.com` | GitHub API address for the GitHub integration |
| `--pgit-binary` | `PLAINGIT_PGIT_BINARY` | a `pgit` file next to the server | `pgit` binary offered at `/download/pgit` |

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

- Google: create an OAuth client (Web application) in Google Cloud, with the redirect URL `https://YOUR-HOST/login/oidc/google/callback`, then start with `--google-client-id` and `--google-client-secret`.
- Proton: Proton has no login for other apps yet, but its SimpleLogin service does, and SimpleLogin users sign in with their Proton account. Create an app at app.simplelogin.io (Developer), with the redirect URL `https://YOUR-HOST/login/oidc/proton/callback`, then start with `--proton-client-id` and `--proton-client-secret`.
- Your own SSO (Keycloak, Authentik and so on): register `https://YOUR-HOST/login/oidc/sso/callback`, then start with `--oidc-issuer`, `--oidc-client-id` and `--oidc-client-secret`. Your SSO decides who may log in, so its users get an account on first login even with closed sign-up.

Google and Proton follow the sign-up setting: with closed sign-up, only people who already have an account (matched by verified email) can use them. A user whose verified email matches an existing account logs in to that account.

## GitHub and GitLab

Settings, Integrations connects your GitHub account and any number of GitLab servers with a personal access token. New repository, Import then lists their repositories to pick from, and imports or mirrors the one you pick. You can still import any https Git URL with its own token.

## Backup

Stop the server and copy the data folder. That is all of it.

## Develop

```sh
make dev    # rebuilds the frontend on change, serves it from disk
make test   # Go tests, including real git push and clone over HTTPS and SSH
```

`tests/acceptance` is a black-box suite that drives a running server through git, API v1, the runner protocol, MCP, webhooks, `pgit` and the browser: `cd tests/acceptance && pnpm install && pnpm test`. See [tests/acceptance/README.md](tests/acceptance/README.md).

Code is grouped by feature:

- `internal/accounts`: users, sessions, access tokens, SSH keys
- `internal/repos`: repos, namespaces, roles, collaborators, ref changes after a push
- `internal/mergerequests`: merge requests, line comments, approvals, merging
- `internal/checks`: commit statuses from CI
- `internal/webhooks`: hooks and signed deliveries
- `internal/mirrors`: import and mirror from another Git host
- `internal/events`: turns pushes and merges into merge request updates, webhooks and pipelines
- `internal/pipelines`: the pipeline file, stages, jobs, logs and the runner protocol
- `crates/pgit/`: the Rust CLI and runner
- `internal/gittransport`: smart HTTP and the built-in SSH server
- `internal/browse`: tree, blob, log, diff, blame and README, read through system `git`
- `internal/web`: routes and page data. Each page's data is inlined into `index.html`, so the first paint needs no fetch.
- `web/`: the React frontend, built into `internal/web/dist` and embedded in the binary

## Keyboard

`⌘K` (or `Ctrl+K`) opens the command palette. It is the only shortcut. Type to find:

- repositories, settings and commands, such as merge requests, pipelines or the clone URLs
- files and branches or tags of the repository you are in. Switching branch keeps the file you are on.
- code: choose "Search code for ..." to list matching lines, then open one at that line
- a line: `:42` or `line 42` on a file page

In a comment box, `⌘Enter` sends.
