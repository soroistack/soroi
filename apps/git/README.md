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
| `--oidc-issuer` | `PLAINGIT_OIDC_ISSUER` | off | OIDC provider URL. Turns on "Log in with ..." |
| `--oidc-client-id` | `PLAINGIT_OIDC_CLIENT_ID` | | OIDC client ID |
| `--oidc-client-secret` | `PLAINGIT_OIDC_CLIENT_SECRET` | | OIDC client secret |
| `--oidc-name` | `PLAINGIT_OIDC_NAME` | `SSO` | Provider name on the login button |

## Merge requests

Push a branch, then open a merge request from the Merge requests tab or the Branches page. Reviewers comment on lines in the Changes tab (hover a line number and press `+`), approve, and merge. A merge makes a merge commit on the target branch. If you merge on the command line and push, the merge request becomes merged by itself.

## CI: webhooks and the Checks API

Nothing runs CI here. Connect your own:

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

## OIDC login

Register `https://YOUR-HOST/login/oidc/callback` as the redirect URL at your provider (Keycloak, Authentik, Google, GitLab and so on), then start with `--oidc-issuer`, `--oidc-client-id` and `--oidc-client-secret`. The provider decides who can log in: a new user gets an account on first login, even with closed signup. A user whose verified email matches an existing account logs in to that account.

## Backup

Stop the server and copy the data folder. That is all of it.

## Develop

```sh
make dev    # rebuilds the frontend on change, serves it from disk
make test   # Go tests, including real git push and clone over HTTPS and SSH
```

Code is grouped by feature:

- `internal/accounts`: users, sessions, access tokens, SSH keys
- `internal/repos`: repos, namespaces, roles, collaborators, ref changes after a push
- `internal/mergerequests`: merge requests, line comments, approvals, merging
- `internal/checks`: commit statuses from CI
- `internal/webhooks`: hooks and signed deliveries
- `internal/mirrors`: import and mirror from another Git host
- `internal/events`: turns pushes and merges into merge request updates and webhooks
- `internal/gittransport`: smart HTTP and the built-in SSH server
- `internal/browse`: tree, blob, log, diff, blame and README, read through system `git`
- `internal/web`: routes and page data. Each page's data is inlined into `index.html`, so the first paint needs no fetch.
- `web/`: the React frontend, built into `internal/web/dist` and embedded in the binary

## Keyboard

`⌘K` palette, `t` find a file, `w` switch branch, `j`/`k` move in lists, `g h` home, `g c` commits, `g m` merge requests, `g b` branches, `g s` settings, `n` new repo. In a comment box, `⌘Enter` sends.
