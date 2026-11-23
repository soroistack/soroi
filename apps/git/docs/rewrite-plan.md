# Rewrite plan: Rust for speed, TanStack Start for the web

PlainGit moves from one Go server to two parts. Parts that must be fast are Rust. The web stack is TanStack Start, the same as the owner's other apps (Dokkr), so translations, auth, forms and code layout match.

## Parts

| Part | Language | Does |
| --- | --- | --- |
| `crates/gitd` | Rust | The front door. Serves git over HTTPS (smart HTTP) and SSH, streams packs from system `git`, and proxies every other HTTP request to the web app. |
| `apps/web` | TypeScript, TanStack Start | Everything else: UI, auth, API v1, MCP, merge requests, pipelines and the runner protocol, workspaces, integrations, mirrors, webhooks. Owns the database. |
| `crates/pgit` | Rust | The CLI and CI runner (today's `pgit/`). |

### How gitd and web talk

gitd never opens the database. It asks the web app on a local port, with a shared secret:

- `POST /internal/git/authorize` with the credentials (HTTP basic user and password or token, or the SSH key fingerprint), the repo path and the service (`git-upload-pack` or `git-receive-pack`). The answer: allowed or not, the repo folder, whether it is a mirror (refuse push), or linked (push through), and the user.
- `POST /internal/git/pushed` after a push changed refs, with the ref changes and the pusher. The web app runs what follows a push: merge request updates, webhooks, pipelines.
- A pre-receive hook for linked repos calls gitd, which calls the web app for the remote and token.

### Web stack (same as Dokkr)

TanStack Start with Nitro, tRPC with TanStack Query, TanStack Form and Table, Drizzle, better-auth (email and password, Google, Proton through SimpleLogin, any OIDC), zod, Base UI, cmdk, lucide-react, sonner, Tailwind v4, oxlint, oxfmt, vitest. Code layout and rules follow Dokkr's AGENTS.md: feature folders, no classes, one component per file, tRPC routers per feature.

- Database: SQLite by default (one data folder), Postgres optional (for the hosted version). Drizzle schema in both dialects, one set of migrations each.
- Git reads for the UI (tree, blob, log, diff, blame, graph, grep) run system `git`, like today.
- API v1, the runner protocol and MCP keep their contracts (`docs/api-v1.md`, `docs/runner-protocol.md`), so `pgit` keeps working unchanged.

### Shipping

- One file for self-hosting: the `plaingit` Rust binary embeds the web app (compiled with `bun build --compile`). On start it writes the web binary to the data folder, runs it on a local port and proxies to it. It needs only `git` on the host.
- A Docker image with the same binary.
- The CLI stays the same: `plaingit serve`, `plaingit user create`, the same flags and env names.

## Order

1. **Acceptance tests first.** A black-box suite in `tests/acceptance` (TypeScript, vitest, Playwright) that drives a running server only through its real interfaces: git over HTTP and SSH, API v1, the runner protocol, MCP, webhooks, and the browser. It must pass against today's Go server. It is the definition of done for the rewrite.
2. Scaffold `apps/web` and `crates/gitd`, and move `pgit/` to `crates/pgit`.
3. Port feature by feature until the suite passes against the new stack: accounts and auth, repos and browsing, git transport, merge requests, webhooks and checks, pipelines and runners, workspaces, integrations and mirrors, MCP, landing and settings.
4. Remove the Go server, update the README, Dockerfile and release build.

The internal page data of today's Go server (`/api/page`) is not a contract. The new UI uses TanStack Start loaders and tRPC, and the browser tests check what a person sees and does.
