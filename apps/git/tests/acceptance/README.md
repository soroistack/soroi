# Acceptance tests

A black-box suite for PlainGit. It starts a real server and drives it only through its real interfaces: git over HTTP and SSH, API v1, the runner protocol, MCP, webhooks, the `pgit` CLI and runner, and a headless browser. It is the definition of done for the rewrite (see [docs/rewrite-plan.md](../../docs/rewrite-plan.md)): the new stack is done when this suite passes against it.

The internal page data (`/api/page`) and the UI's own `/api/...` endpoints are not a contract, so no test calls them. Browser tests find elements by role, label and visible text, not by CSS classes, so a new UI with another structure can pass.

## Run

Needs Node 22, pnpm, Bun, Rust (cargo), git 2.40 or newer, `ssh` and `ssh-keygen`, `openssl`, and the Playwright Chromium headless shell (`pnpm --filter plaingit-acceptance exec playwright install chromium-headless-shell`).

```sh
pnpm install          # at the repository root
cd tests/acceptance
pnpm test
```

The global setup runs `pnpm build` at the repository root (the web app, then gitd into `target/release/plaingit`), runs `cargo build --release -p pgit`, and makes a self-signed certificate for the fake https hosts. A full run takes about two minutes.

Run one file with `pnpm vitest run tests/mirrors.test.ts`, one test with `-t "squash"`.

## Run against another build

```sh
PLAINGIT_BIN=/path/to/plaingit PGIT_BIN=/path/to/pgit pnpm test
```

Either variable skips its build.

The server binary must keep today's command line:

- `plaingit serve --data <dir> --http 127.0.0.1:<port> --ssh 127.0.0.1:<port> --url http://127.0.0.1:<port>`, plus `--open-signup`, `--name`, `--source-url`, `--mirror-interval`, `--pgit-binary`, `--github-api-url` and `--oidc-issuer`, `--oidc-client-id`, `--oidc-client-secret`, `--oidc-name`, and `--database-url` with Postgres, as each test needs.
- `plaingit user create --username <u> --email <e> --password <p> --data <dir>`. The first user is the admin.
- `plaingit token create --username <u> --name <n> --data <dir>`, which prints only a `pgt_` token.
- `GET /health` answers 200 once the server is ready.

The harness also starts the server with `SSL_CERT_FILE`, `GIT_SSL_CAINFO` and `NODE_EXTRA_CA_CERTS` pointing at the test certificate. A server must trust it for imports, mirrors and the GitLab integration, through these standard variables.

Other knobs:

| Variable | Default | |
| --- | --- | --- |
| `ACCEPTANCE_WORKERS` | `4` | Test files that run at once. Each file starts its own server. |
| `ACCEPTANCE_BROWSERS` | `2` | Browsers that run at once, across all files. |
| `ACCEPTANCE_CHROME` | the cached `chromium_headless_shell-1255`, else the one `playwright install chromium-headless-shell` installs | Chromium binary. It always runs headless. |
| `ACCEPTANCE_KEEP` | off | Keep each server's temp folder (data, work trees, `server.log`) and its Postgres database. |
| `PLAINGIT_TEST_DATABASE_URL_BASE` | off | A Postgres server, like `postgres://postgres@127.0.0.1:5432`, whose user may create databases. Each test server then gets a new database there instead of SQLite, dropped when it stops. |

## Layout

- `harness/`: starting servers (`server.ts`), HTTP calls (`api.ts`), git and SSH (`git.ts`), the runner protocol (`runner.ts`), `pgit` (`pgit.ts`), the browser (`browser.ts`), and fakes: a webhook receiver (`webhook-sink.ts`), an OIDC provider (`fake-oidc.ts`), https hosts for GitLab and import sources (`https-fake.ts`), and a GitHub or GitLab for linked repos (`fake-forge.ts`) whose git and pull requests are repos on the server under test.
- `tests/`: one file per area. Each file starts one server for its tests. Tests in a file run in order and make their own users, so they do not see each other's repositories or jobs.

| File | Covers |
| --- | --- |
| `git-transport.test.ts` | HTTP push and clone with token and password, private and public access, wrong credentials, read and write collaborators, first push without main sets HEAD, refs, SSH with keys, unknown keys, keys without write access |
| `api-repos.test.ts` | `GET /user`, 401s, create, list, get, contents at branch, tag and commit, 404 for hidden repos |
| `api-merge-requests.test.ts` | create, list by state, get, comments, merge, squash, delete source, conflicts, close and reopen, permissions, merged by a command-line push, noSource |
| `api-pipelines.test.ts` | list with ref filter, run, get, cancel, retry, job logs with offset and `X-Job-State`, permissions |
| `api-workspaces.test.ts` | personal workspace first, create, slugs, members and owners, member push access |
| `checks.test.ts` | Checks API statuses, combined state, permissions, `checkState` on merge requests |
| `runner-protocol.test.ts` | register, bad tokens, claim, CI variables, stages, failure skips later stages, `ci/<job>` statuses, job token clone, cancel flag, finish, long poll wake-up |
| `runner-long-poll.test.ts` | an idle job request is held open, then answers 204 |
| `runner-projects.test.ts` | runner scopes all, selected and instance, collaborators, owner and admin checks |
| `pipeline-file.test.ts` | `.plaingit-ci.yml`: images, variables, templates, `only:` for branches and tags, no pipeline without jobs, broken files fail with the error |
| `mcp.test.ts` | self-hosted `/mcp` answers 404, with or without a token |
| `suite-mcp.test.ts` | suite mode: Soroi relay tokens, tools/list and tools/call without initialize, code and merge requests, read access lists and runs only GET tools, permissions follow the person and the workspace of the token, `pgt_` refused on `/mcp`, relay token refused on API v1 and git |
| `webhooks.test.ts` | push and merge request events, HMAC `X-Hub-Signature-256`, event filters, ping, who may add hooks |
| `mirrors.test.ts` | import from an https remote, URL rules, mirrors follow HEAD and refuse pushes, mirror sync with webhooks and no pipelines, private import token never in the repo config |
| `cli.test.ts` | `pgit login`, `repo list/create`, `mr create/list/view/comment/merge`, `pipeline list/view/run`, `job log` and `--follow`, `workspace` |
| `runner-pgit.test.ts` | `pgit runner register` and `run --executor shell` running real pipelines: checkout, variables, logs, failure, cancel |
| `browser-auth.test.ts` | first user becomes admin, landing page and binary download, dark mode, closed and open sign-up, login, logout |
| `browser-oidc.test.ts` | SSO login with a fake provider: new accounts, verified email linking, unverified emails, forged state, failed exchange |
| `browser-browse.test.ts` | create a repo in the form, empty repo page, files, README, blob, raw, blame, history, commits, commit diff, branches, tags, public and private |
| `browser-palette.test.ts` | ⌘K: repositories, file search, code search to a line, `:line` and `line N`, branch switch keeps the file |
| `browser-merge-requests.test.ts` | open from Branches, inline line comment, side by side diff, safe markdown, approvals, close and reopen, squash merge |
| `browser-compare-graph.test.ts` | compare with three and two dots, unknown refs, merge request links, commit graph and branch filter |
| `browser-workspaces.test.ts` | switcher, new workspace, members, settings, rename, delete only when empty |
| `browser-settings.test.ts` | SSH keys, access tokens, theme saved to the account, dark mode contrast, runners page usage and project editor, registration token reset, CLI commands, account |
| `browser-repo-settings.test.ts` | collaborators, webhooks with test delivery, default branch, visibility, rename, delete, admin only |
| `linked-repos.test.ts` | link a GitHub repo through a connected account, someone else's account is refused, a fresh read fetches new commits, push through over HTTP and SSH, rejections (non-fast-forward, protected branch) with the original's message and no change, the token never on disk or in logs, pull requests: create, list, view, comment, line comments, close, reopen, squash and merge, delete source, readable provider errors, the viewer's own account acts, PlainGit permissions still apply |
| `linked-repos-gitlab.test.ts` | link a GitLab repo, push through, a protected branch with GitLab's message, merge requests: create, list, comment, close, reopen, squash merge with source removal, cannot merge |
| `browser-linked-repos.test.ts` | the Link, Copy once and Mirror choice in the import picker, the linked repo page, a pull request labeled GitHub PR #N: comment, approve, squash merge, GitHub refusing an approval, collaborators on GitHub with invitations, members on GitLab |
| `browser-integrations.test.ts` | connect GitHub and GitLab against fakes, list and filter their repos, import through GitLab, a token never goes to another host, disconnect |

## Skipped, and why

- **Google and Proton follow the sign-up setting** (`browser-oidc`). Their issuer URLs are fixed and no flag points them at a fake provider. The `--oidc-issuer` provider is tested, but it always creates accounts.
- **Import through GitHub** (`browser-integrations`). GitHub's clone URLs are on github.com, and the token may only go to that host, so it would need the real GitHub. Listing GitHub repos is tested through `--github-api-url`.
- **Job timeouts and silent runners** (`runner-protocol`). `timeoutSeconds` is 3600 and cannot be set in the pipeline file, and a silent runner counts as gone after 10 minutes.
- **The docker executor** (`runner-pgit`). It needs Docker and image pulls. The shell executor runs the same protocol.

## Writing tests

- Use only interfaces a person or a client uses: git, API v1 (`docs/api-v1.md`), the runner protocol (`docs/runner-protocol.md`), MCP, webhooks, the CLI and the browser.
- When a test needs setup that only the browser can do, and many tests need it, add a small API v1 endpoint or CLI command to the server, document it, and list it for the rewrite.
- Make new users per test with `server.newUser()`. Wait for results with `waitFor`, not fixed sleeps, except to prove that nothing happens.
- Browser: `browsing.page(user)` logs in once per user and reuses the session. Wait for `networkidle` before pressing Control+K (`openPalette`).
