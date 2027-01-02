# AGENTS.md

Instructions for AI coding agents in this repository. Read the code to learn how things work. This file holds only decisions and rules that the code does not show.

## Before you finish a task

1. Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.
2. Add or update tests for every service, provider and safety rule you change.
3. Update every hand-made copy of what you changed (see "Keep in sync").

Never run `pnpm build` during normal work. Commits are allowed in this project: commit each finished step as a small, focused commit. Do not push.

## Product

- **This is Soroi Deploy (was Dokkr), the single-owner MVP** (`docs/mvp.md`). Production runs this code at deploy.soroi.dev since the switch on 2026-12-08 (`docs/plans/deploy-central-login.md`, repo root); release it with the repo-root `deploy-release` workflow (`release` on). It runs on one of its own app servers, outside Docker, behind the agent's Caddy (`/etc/dokkr/local-sites.json`, `agent/src/host/local-sites.ts`). One owner, their own Hetzner token, no billing or sign-up in the UI. MCP is on through Soroi MCP in Account (see "MCP"); Approvals stay in Deploy. The bullets below describe the hosted product Dokkr was built as; its server code is still here.
- User-facing text says Soroi Deploy, never Dokkr: UI, page titles, landing page, emails, plans, errors, MCP tool descriptions, CI snippets (secrets `SOROI_DEPLOY_TOKEN`, `SOROI_WORKSPACE_TOKEN`) and docs. Internal names keep `dokkr`, because renaming them breaks servers, CI or links: env vars (`DOKKR_*`), Docker images, containers, volumes, networks and labels (`dokkr/*`, `dokkr-postgres`, `dokkr-app-*`, `dokkr.*`), the agent binary `dokkr-agent`, systemd units, paths like `/etc/dokkr/`, the pm2 process `dokkr`, database tables and columns, operation and tool names, the `dns: "dokkr"` mode, the `dokkr` log stream, the `x-dokkr-workspace` header, Hetzner firewall rule descriptions and the config files the agent writes on servers (a new header text rewrites them and reloads Postgres).
- Every app database gets a locked copy each night (`features/offsite-backups`): encrypted `pg_dump`s in an Object Lock (COMPLIANCE) bucket, uploaded through presigned URLs so app servers never hold the storage key. `planSharedDatabase` refuses a database while `OFFSITE_*` is not set. Never add a path that creates a database without it.
- Every app with a persistent folder (`dataPath`) gets a locked copy of it each night, in the same bucket under `data/<appServerId>/<slug>/` (host command `uploadAppData`, protocol 7). The agent pauses the app's containers (`docker pause`) only while it copies the SQLite files it finds by their header, with their `-wal` and `-journal`, then archives the rest live (`tar | gpg`, streamed, no plain archive on disk). Folders over `DATA_COPY_MAX_BYTES` (4 GiB) and servers short of disk are skipped with a reason, and a skip alerts like a failure. The command runs in the build lane, so no deploy starts an unpaused container during the pause. Restores go only into a new folder (`pnpm data-copy:fetch`, `docs/mvp.md`); never restore into a live folder.
- Dokkr is mission control for cloud infrastructure on Hetzner, at deploy.soroi.dev. Its tools are part of Soroi MCP.
- **Dokkr-hosted only.** Users never give Dokkr a Hetzner token. All resources live in Dokkr's own Hetzner projects (the project pool). Dokkr charges the user's card at the Hetzner price plus a markup.
- The tenant is a **workspace**: a Soroi Account workspace with the same uuid as Deploy's `workspace` row. See "Identity (Soroi Account)".
- The superadmin runs the platform: the project pool, workspaces, quotas and abuse. It is one person, `SUPERADMIN_EMAIL` (`kaareloun@gmail.com`) in `features/accounts/server/superadmin.ts`, a constant on purpose: no env variable or UI adds another. `OPERATOR_EMAILS` only lists who gets operator alert emails; it gives no access.
- Never mention Hetzner in user-facing text: UI, plans, errors, emails, landing page. People pick locations and server sizes; the provider behind them stays unnamed. Code names, the owner setup CLI and ops docs may say Hetzner.
- English only. Write strings in the JSX. There is no `t()`.

## Identity (Soroi Account)

- People sign in only through Soroi Account (`apps/account`): cookie `soroi` on `SOROI_DOMAIN`, read with `@soroi/auth` (`features/accounts/server/auth.ts`, `migrate: "manual"`). Deploy has no login, sign-up, password, session or 2FA pages; settings link to Account.
- Account's database is `IDENTITY_DATABASE_URL` (schema `auth`), a second pool (`identity-db.ts`) that connects lazily: Deploy starts and `/api/health` stays ok without it. Deploy never migrates it. Read people, workspaces and roles only through `features/accounts/server/service.ts`; the read-only table views are in `identity-tables.ts`, which is not a `*schema.ts` on purpose, so drizzle-kit never sees it. Deploy writes nothing there except what `@soroi/auth` does on a session read (`auth.sessions` last seen) and the SDK keys (below).
- One Soroi workspace = one Deploy workspace, same id. Deploy's `workspace` row holds only Deploy settings (Hetzner project, status, a cached name that `workspaceAccess` refreshes). Roles come from `auth.members` (owner, admin, member). Rename, members and invites live in Account.
- SDK keys (`features/sdk-keys`, page `/sdk-keys`) are the project keys of `@soroi/sdk`. They moved here from Account: Deploy is the developer console (to be renamed Console, KAA-137). They live in schema `keys` of Account's database: Account runs its migrations, grants Deploy select, insert and update (`grants.ts`) and still serves the SDK's `/api/sdk/email`; Monitor, Analytics and Issues check the keys. Like the rest of Deploy, they work only in workspaces with Deploy enabled (`workspaceProcedure`). Members see the keys; owners and admins make and revoke them, which records `sdk_key.created` and `sdk_key.revoked` audit events.
- Deploy works only in workspaces enabled with `pnpm workspace:enable <owner e-mail | name | id>` (`workspaces/server/enable-deploy.ts`, also sets `OWNER_QUOTA`). Every other workspace gets `/not-enabled` and FORBIDDEN from tRPC, so a sign-up cannot spend the owner's Hetzner token. Never create a `workspace` row anywhere else.
- The active workspace is the Soroi session's (`session.workspaceId`). The shared `WorkspaceSwitcher` from `@soroi/suite` sets it in every Soroi app; Deploy shows it in the top bar and on `/not-enabled`, and lists all Soroi workspaces, with or without Deploy. The `x-dokkr-workspace` header or subscription param may name another workspace the person belongs to.
- The shared cookie alone does not open Deploy, because every Soroi app receives it. The browser also needs Deploy's own host-only cookie, tied to that session (`accounts/server/browser-lock.ts`, `@soroi/suite/browser-lock`). `/unlock` sends the browser to Account's `/unlock`, which answers with a one-minute ticket; Account has the same lock on its own pages. `viewerFromHeaders` checks it. `sessionViewer` does not: use it only in guards that decide where to send a person. A browser not seen before records `account.new_browser`, which emails the owner. Without `DEPLOY_RELAY_SECRET` (development) the lock is off.
- tRPC and pages read only the cookie (`viewerFromHeaders`). Bearer tokens, Soroi API tokens included, never act as a person there; agents reach Deploy only through Soroi MCP in Account, which calls `/mcp`.
- Account is the only OAuth server for agents. Deploy has none: no consent page, no Agents page. Settings links to Account's `/agents` page (`aiAgentsUrl`), where people connect agents and set their access per workspace and app. So approve and reject always come from a browser session. Owners and admins approve and reject; a member may only withdraw a plan they or their agent made.
- User id columns hold Soroi user ids (uuids) as text, without foreign keys. Names and e-mails come from Account at read time (`getUsers`, `getUserEmails`).
- `legacy-auth-schema.ts` keeps the better-auth tables until the production switch is done: nothing reads them except `pnpm identity:import` (`accounts/server/identity-import.ts`, dry run unless `--apply`). The migration that drops them removes the file.
- Never host tenant apps or zones under soroi.dev (`RESERVED_DOMAINS`): the `soroi` cookie reaches every subdomain.

## Code structure

Code is grouped by feature. Find a thing by its feature name.

```
src/
  routes/          thin route files: path, loader, compose feature components
  features/<name>/
    components/    UI, one component per .tsx file
    server/        router.ts (tRPC), service.ts (use cases), schema.ts (Drizzle), other server-only files
    <name>.ts      shared constants, zod schemas and types for UI and server
    *.test.ts      tests next to the code
  providers/       integrations with outside APIs (hetzner/, later cloudflare/ …). Server-only.
  ui/              design system primitives
  platform/        app-wide wiring: env, db, trpc, root router, encryption, background jobs
```

- Do not create `lib/`, `utils`, `helpers`, `common` or `misc` files or folders. Name each file for the one thing it holds.
- A feature owns its UI, router, service, tables and tests.
- A feature calls another feature only through that feature's `server/service.ts`. The exception: a Drizzle schema may import another feature's table for a foreign key.
- `features/*/server/**` and `providers/**` are server-only. lint stops UI code from importing them. `import type` is allowed.
- `platform/root-router.ts` only merges feature routers. `platform/schema.ts` only collects feature tables. `platform/jobs.ts` only lists background jobs.
- Feature services depend on provider capability interfaces (`providers/hetzner/capabilities.ts`). Hetzner response shapes never leave `providers/hetzner`.
- Route guards are `createServerFn` files outside `server/` (for example `features/accounts/session-guards.ts`, `features/admin/operator-guard.ts`), because route files import them. Call them from `beforeLoad`.
- File names: components are PascalCase `.tsx`. Everything else is kebab-case `.ts`.

## Code style

- Plain functions, objects and closures. **No classes. No decorators.** No DI containers, no inheritance. lint enforces the first two (`tooling/oxlint-plugin-dokkr.js`).
- Create library classes (`Error`, `TRPCError`, `Resend`) only where the library needs them.
- Expected failures return a discriminated union (`{ ok: false, reason }`). Unexpected failures throw an `Error` with a `cause`.
- No non-null assertions (`!`). Narrow the value or throw.
- Infer types from existing values. Do not restate a shape.
- Use `createIsomorphicFn` instead of `typeof window` checks.
- Read server env only through `~/platform/env`. Never read `process.env` elsewhere.
- `~/platform/env` and `env-schema.ts` are server-only (`@tanstack/react-start/server-only`): `pnpm build` fails when either reaches the browser bundle. Browser code reads `VITE_*` values only from `clientEnv` in `~/platform/client-env`. The suite domain comes from `suite-domain.ts` (run-time `SOROI_DOMAIN`, see `@soroi/suite/runtime`). A new `VITE_*` value goes into `clientEnvSchema` there.
- Store money in cents (integers). Prices come from Hetzner `/pricing` at run time. Never hardcode a Hetzner price.
- Comments: only where a reviewer would ask "why". Write them in short, plain sentences.

## Data flow

- Without a header the workspace is the Soroi session's active one. Subscriptions may name it in tRPC `connectionParams.workspaceId`, because EventSource cannot send headers. Queries and mutations use the `x-dokkr-workspace` header. `setRequestWorkspace()` sets both.

- tRPC v11 inside TanStack Start. A route `loader` calls `ensureQueryData`. The component reads with `useSuspenseQuery`.
- Everything on screen at first paint comes from a loader and renders on the server: the shell's data (`_app` loader: `workspaces.me`, `operations.listPending`), the open tab (`loaderDeps` on `tab`), a search in the URL (`?q=`). Subscriptions only update data after that.
- Data for dialogs, pickers and the command palette: prefetch it in the page loader when it is cheap. Otherwise spread `prefetchOnIntent(...)` (`platform/prefetch-on-intent.ts`) on the trigger, so the dialog opens filled.
- `useQuery` is for data the person types (domain search, repo lists), for Hetzner data that may fail (prices, options: the loader prefetches with `.catch`, the component shows a notice) and for dialog data prefetched on intent. Every `useQuery(` call needs a `// client-query: <reason>` comment right above it. Lint enforces it (`dokkr/explained-hooks`).
- `useEffect` and `useLayoutEffect` are a last resort: window or browser APIs with no React event (⌘K, IntersectionObserver), timers, imperative widgets (motion values, Stripe Elements). Use derived state, event handlers, subscription `onData`, keys, CSS or `useSyncExternalStore` first. Every call needs a `// effect: <reason>` comment right above it. Lint enforces it.
- The first paint must be final: no JS measuring for layout (use SVG `viewBox`, percentages, container queries), no layout shift after hydration. Server and hydration render the same text: relative times use `useNow` (the `_app` loader's `renderedAt`), dates format with `timeZone: "UTC"`, browser-only values come from `useSyncExternalStore` with a server snapshot.
- No loading placeholders for page data. Shimmer is allowed only for client-only live data (metrics streams, action progress).
- Procedures: `publicProcedure` → `protectedProcedure` → `workspaceProcedure` (tenant reads) or `operatorCan("<resource>.<ability>")` (operator console, `features/admin/server/operator-procedure.ts`). Every tenant query filters by `ctx.workspace.id`.
- Tenant mutations use `activeWorkspaceProcedure` (`features/workspaces/server/active-workspace-procedure.ts`). A suspended workspace can read but not change anything.
- Roles: owners and admins may do everything. Members see everything, but change only what `features/workspaces/member-access.ts` lists (deploy, restart, roll back). `workspaceProcedure` refuses every other mutation from a member, and the operations engine applies the same rules to each plan, whether it comes from the UI or MCP. A member's paid or destructive plan, and a deploy of a chosen commit, waits up to 24 hours (`MEMBER_PLAN_TTL_MS`) for an owner or admin, who also runs it. A new operation or mutation is for owners and admins until it is listed there, and `member-access.db.test.ts` fails until it is on its list too.
- The UI hides or disables what a member cannot use (`useCanManage`, `ManagersOnly` in `features/workspaces/components`). `usePlannedChange` turns a member's confirm into "Ask for approval", so paid and destructive buttons stay visible.
- App pages use `requireUser` in `beforeLoad`: signed-out visitors go to the Account login with `next` back to the page, a browser Account has not confirmed to `/unlock`, a workspace without Deploy to `/not-enabled`, a person without a workspace to Account's `/welcome`. Operator pages use `requireOperatorPage`, which returns 404 to everyone else. The client gets only the boolean `can` map, never a role.
- Superadmin access (`superadminAccess`, `operatorAccessOf`): the owner email, verified, in a Soroi session whose sign-in `method` is `"google"`. Account sets the method when it creates the session; no client sets it.
- Everyone else gets 404 on every `/admin*` page and NOT_FOUND from every `operatorCan` procedure, signed in or not.
- Dev bypass: with `APP_ENV=development` the owner gets in after any browser sign-in (not an API token) and the panel shows a banner. Production requires Google.
- Platform-wide reads (`getPlatformOverview`, `listPlatformAuditEvents`, `searchAllWorkspaces`, net costs) are for operator procedures only. MCP never imports admin code (`features/mcp/server/admin-isolation.test.ts`).
- A resource that belongs to another workspace returns NOT_FOUND, never FORBIDDEN.

## Database

- Drizzle with `casing: "snake_case"`. Tables use `pgTable("name", (t) => ({ … }))`, uuid primary keys with `defaultRandom()`, and `createdAt` with `defaultNow()`.
- Every timestamp column uses `t.timestamp({ withTimezone: true })`. Database sessions run in UTC (`platform/db.ts`).
- A feature's tables live in `features/<name>/server/schema.ts`. Add new schema files to `platform/schema.ts`.
- Every schema change ships with a migration from `pnpm db:generate` in the same commit. Never use `drizzle-kit push`. Never apply SQL by hand.
- **Parallel agents in worktrees:** do not commit files in `drizzle/`. The merging agent generates one migration after the merge. You may generate migrations locally to test, against your own database.

## Secrets and safety

- Encrypt Hetzner tokens, S3 credentials, database passwords and backup cipher passes with `secrets.encrypt` (`platform/secrets.ts`). Decrypt them only inside `providers/` and database engine code.
- Hash tokens that only need comparing (CI deploy tokens, agent tokens) with `hashToken`. Show them once.
- Store ciphertext only in `text` or `jsonb` columns of a table with a single-column primary key. `pnpm secrets:reencrypt` (`platform/reencrypt-secrets.ts`) finds it there when a key is rotated. Rotation steps: `docs/deploy.md` section 11.
- Never log, return or put a secret or token into an audit event or error message.
- Every mutation that changes infrastructure or billing goes through the operations engine (plan → approve → execute). That engine records the audit event.
  - Define an operation with `defineOperation` in `features/<name>/server/operations.ts` and add it to `features/operations/server/registry.ts`.
  - Operation input must be JSON-safe (no `Date`) and contain no secrets. It is stored as-is. Generate secrets inside `execute` and store them encrypted in the feature's own table.
  - Revealing a secret, making or widening a deploy token and changing the approval level need a sign-in or re-authentication of the last 15 minutes (`features/accounts/server/step-up.ts`, `SENSITIVE_PATHS`). Approving and confirming (`isApprovalPath`) follow the workspace's approval level: only "all_2fa" asks for a fresh Account check, one per approval (`approval_step_up` keeps the check each session used). The client sends the person to Account's `/reauth` and back, then runs the same mutation again (`useResumeAfterReauth`, keyed by the tRPC path, the page and `meta.reauthOwner`), so the click takes effect. A component with such a mutation calls that hook. A new procedure of either kind must be listed there; a test checks the names.
  - The approval level (`workspace.approval_level`, Settings, owners and admins, audit event `workspace.approval_level_changed`): every level holds paid, destructive and sensitive agent plans, a new app (`app.create`) included. "all_2fa" is the default and asks for the Account check on each approval; "all" needs only the session. A person's own paid or destructive change gets its confirm dialog on every level. `decideApproval` holds the rules.
  - Only a person approves or rejects a plan, in the Deploy UI with a browser session. Never expose approve or reject to MCP or a bearer token (`mcp/server/approval-isolation.test.ts`).
  - The Approvals page approves or rejects several selected plans with one confirmation (`operations.approveMany` / `rejectMany`, `decidePlans`). Each plan goes through `approvePlan` / `rejectPlan` and gets its own audit event with a shared `batchId`. Destructive plans are approved together with the others: the dialog turns red, counts and marks them. A dialog closes on confirm; the rows show that their plans run. Plans run in the order they were planned. The Approve button on a row runs the plan on the first click; a destructive plan asks first (`ApproveButton`). History under the list shows what people decided and agent plans that expired (`listReviewedPlans`). The client then executes the approved plans one at a time. The list groups plans by actor and operation (`groupPendingPlans`), oldest first so new plans never push the others down, and keeps the plans this tab still runs (`useRunningPlans`), because approved plans leave `listPending` at once. A row hides its effects behind "Show details"; the plan page shows them all.
- Other changes made by operators or users record an event with `recordEvent` (`features/audit/server/service.ts`). Secret fields are removed by key name (`*token`, `*password`, `*secret`, `*apiKey`, `encrypted*`). Never put a secret under another key name.
- Only `getProjectToken` reads `hetzner_project.encrypted_token`. Every other query selects explicit columns.
- Destructive and paid operations need explicit approval, as far as the workspace's approval level asks for it. The plan shows exactly what happens and the monthly price.
- Tests never use a real Hetzner token. Use the fake Hetzner API (`providers/hetzner/fake`) or MSW.

## Cloud resources

- Create every Hetzner resource with `toHetznerName` and `workspaceLabels`, then record it with `recordResource` in the same operation `execute` (`features/cloud-resources/server/service.ts`). Copy the pattern from `features/ssh-keys`.
- Feature routers get `plan` and `confirm` from `createPlanProcedures(planInput, OPERATIONS)` (`features/operations/server/plan-procedures.ts`). Never copy refusal mapping or unwrap code. The UI uses `usePlannedChange(trpc.<feature>, …)` and `PlanConfirmDialog` from `features/operations/components`. Destructive plans get a red confirm button and list their effects; nobody types a name to confirm. Give every plan a meaningful subject label.
- Reads go through `getResource` / `listResources`. Never decide ownership from Hetzner labels or names.
- Every server gets the system egress firewall from `ensureSystemFirewall`. Tenant firewall rules must pass `validateTenantOutboundRules` (no outbound TCP 25 or 465).
- Live progress uses tRPC subscriptions (`async function*` with `tracked`) and `ActionProgress`. Do not poll with queries.
- The mirror sync never marks rows gone after a failed list, and skips rows written after its list started.
- Modules that the operations registry imports must not import env-reading modules (`project-pool` service, `project-clients`, `secrets`, `platform/env`) statically. Load them with a dynamic `import()`, as `cloud-resources/server/project-providers.ts` does. Unit tests import the registry.

- Operations whose Hetzner actions take seconds (volumes, networks, firewalls, IPs) call `finishActions` (track, wait, fail on error), then refresh the mirror rows of every resource the action touched, the server included. Operations whose actions take minutes (snapshots, rebuild) track the action and let the mirror catch up.
- A tenant operation that takes a `serverId` loads it with `getOwnedServer`: same workspace and same Hetzner project, else NOT_FOUND.
- `finishActions`, `callHetzner`, `getOwnedServer`, `refreshServer` and `refreshServerLinks` live in `cloud-resources/server/hetzner-actions.ts`. Import them through the cloud-resources service. After a server is created, deleted or refreshed, call `refreshServerLinks`.
- Once a resource exists in Hetzner, open its billing first. Mirror reads after that are best effort and only logged, so a failed read never loses usage.
- A server created without firewalls gets the workspace's "default" firewall (SSH 22 and ICMP in) from `ensureDefaultFirewall`. Any applied firewall makes Hetzner drop other inbound traffic. Tenants get at most 4 firewalls per server, because the egress guard takes the fifth.
- Server type changes require the server to be off. Dokkr never cuts power implicitly. Never store or return a root password: `server.create` requires an SSH key.
- The stock queue (`servers/server/stock-queue.ts`, job `servers.stock-queue`) holds launches and resizes of out-of-stock types and runs them when stock returns. It always goes through the operations engine (plan, approve, execute) as the person who queued it: queuing is their approval. Only the start after its own shutdown runs as the system, so the server comes back when that person has lost their role. A queued resize is the only place Dokkr shuts a server down by itself, with an OS shutdown, never a power cut. It starts the server again only when it ran before. Keep the step decisions in the pure `nextStockStep`.
- After a plan's Hetzner actions settle, the UI calls `servers.refresh`. Server metrics go through the servers service caches only.
- Backups belong to the workspace that owns their `bound_to` server. The snapshot sync job records them.

## Billing

- Paid operations set `cost` from billing's `quote*` functions and set `PlanDraft.quota` when they add servers, volumes, IPv4s, load balancers or databases. Never price by hand.
- In `execute`, call `openUsage` when the resource exists, `closeUsage` when it is deleted and `changeUsage` on resize. Use one `resourceRef` `"<projectId>:<kind>:<hetznerId>"` per billed line.
- Hourly prices are stored in millicents. Each resource is capped at its monthly price per calendar month. Totals round up to whole cents.
- Prices shown to users exclude VAT. Never send Hetzner net prices or the markup to the client. The superadmin overview is the one exception.
- `openUsage` and `changeUsage` in the billing service also store `netHourlyMillicents` and `netMonthlyCents`: the selling price turned back into Hetzner's net price with the markup in effect (`netOfSelling`). The superadmin margin (`marginByKind`) uses them and estimates older intervals with the current markup. Never put net prices into a `QuoteLine` or plan: plans reach the client.
- Usage refs: `<projectId>:server|server_backup|primary_ip|floating_ip|volume|image:<hetznerId>`. The IPs feature reuses the `primary_ip` refs the servers feature opens.
- Snapshot usage opens only when Hetzner reports `image_size`, backdated to creation. Never bill the disk-size estimate.
- When the mirror sync marks resources gone, billing closes their usage (`closeUsageForGoneResources`).
- Stripe is reached only through `StripeGateway` (`features/billing/server/stripe.ts`). Tests inject a fake and never call Stripe.
- The test card exists only when `APP_ENV=development` and `STRIPE_SECRET_KEY` is empty. The server enforces this.
- Business details (`setBusinessDetails`, `business-details.ts`): the company name and one EU VAT ID go on the Stripe customer as an `eu_vat` tax ID. Stripe Tax then applies the reverse charge itself; Dokkr never sets tax rates. An Estonian (EE) VAT ID still gets Estonian VAT. Without a Stripe customer the values wait in `workspace_billing` and go to Stripe when the customer is created. `vatIdStatus` mirrors the VIES check (`customer.tax_id.updated` webhook).
- Account's Billing page reads `POST /api/billing/summary` (`account-summary.ts`): a message signed with `DEPLOY_RELAY_SECRET` (`@soroi/suite/billing`), for owners and admins only, without Stripe ids. `POST /api/billing/invoice` (`account-invoice.ts`) gives one invoice for Account's own invoice page, read live from Stripe (`invoiceDocument`), because only Stripe has the invoice number, the VAT and the frozen buyer details. Both share the check in `account-request.ts`. Billing moves to Account step by step (`docs/plans/account-billing.md`, repo root).

## MCP

- Every operation becomes an MCP write tool automatically. Its `description` is what agents read, so write it for them. The exception is an operation with `hiddenFromTools`, which a hand-written write tool wraps (e.g. `set_app_env` stashes secret values, then runs `app.set_env`).
- Add read tools with `defineMcpTool` in `features/<name>/server/mcp-tools.ts` and register them in `registeredTools` (`features/mcp/server/tool-registry.ts`). A tool filters by `ctx.workspace.id` and never returns secrets. A `TRPCError` message reaches the agent. Other errors are hidden.
- Agents connect to Soroi MCP at account.soroi.dev/mcp. Account is the OAuth server, checks membership and the person's access setting (off, read, write per workspace and app), and forwards each `tools/list` or `tools/call` to Deploy's `/mcp` as one POST, without `initialize`. The server is stateless.
- `/mcp` accepts only Account's relay token (`relayClaimsFromRequest` from `@soroi/mcp`, signed with `DEPLOY_RELAY_SECRET`, 60 seconds, for app `deploy`). No cookies, no other bearer tokens, no CORS. It still checks membership and that Deploy is enabled for the workspace (`workspaceAccess`); a refused `tools/call` answers with a tool error that Account passes on.
- The MCP actor comes from the claims (`actorFromRelay`): `tokenId` is Account's `connectionId` (one agent of one person, stable until the person revokes it), `scope` is the access, `label` is the agent's name. `spendCapCents` is 0, so every paid plan waits for a person. An agent has the workspace role of the person who connected it. Plans of the old OAuth grants have no label; `mcp.agentNames` names them from `mcp_grant`.
- Import `@soroi/mcp` only in server code: it uses `node:crypto`. Browser code may use `@soroi/mcp/apps`.
- The old OAuth tables (`oauth_client`, `oauth_authorization`, `oauth_token`, `mcp_grant`) stay until the production switch has run `pnpm identity:import`. Nothing writes them except that import.
- MCP runs only plans that its own connection created and a person approved (`execute_approved_plan`). Approve and reject stay in the UI.
- An operation may set `toolName` to choose its MCP tool name. Otherwise the name is the operation name with dots as underscores.
- Deploy never calls an AI model and holds no model key or SDK (repo root `CLAUDE.md`, "AI only through MCP"). AI work comes from the person's own agent over Soroi MCP.
- The in-app assistant is gone. Old plans and audit events may still hold its `assistant` actor (`StoredActor`, `AUDIT_ACTOR_TYPES`); readers show it as "Assistant". Its tables stay unused in `accounts/server/legacy-assistant-schema.ts` until a migration drops them.

## Simple mode

- Serve the 90% user first: every feature gets a defaults-first path (Small/Medium/Large, nearest location, one plan, one price) before power-user controls. Plain words on simple-mode screens ("Extra disk", "File storage", "Domain"), no Hetzner jargon.
- Only main items sit in the sidebar (Home, Apps, Servers, Databases, Domains, Storage, Billing, Approvals, SDK keys). New building-block pages go in the `advanced` nav group. Every page stays reachable through ⌘K.
- Multi-step changes use a plan bundle: `defineBundleOperation` in the feature's `server/operations.ts`, steps built with `bundleStep`. A bundle cannot be a step of another bundle.
- Refer to an earlier step's result only with `stepRef(...)`. A step that waits on references needs a `placeholder` (a stand-in input or plain effect lines). Without a stand-in input the step must be free and safe.
- Bundles never roll back. Each step opens its own billing, so only what exists is billed. Give steps plain `summary` lines.

## Landing page

- `/` is public: the `_app` guard lets signed-out visitors through only at `/` (route context `user: null`), and `_app.index.tsx` renders the landing page or Home. Every other `_app` page may assume a user. The landing page's sign-in links go to `/sign-in`, which only redirects to the Account login.
- The landing page is a Trail page (`@soroi/ui`, `packages/ui/AGENTS.md`). It has no backend, makes no AI calls and names no prices. Its demos use the app's own components with the data in `features/landing/demo-deploys.ts`. Their log lines are the server agent's (`agent/src/host/deploy.ts`): change both.
- The app has one theme, dark. Only the landing page follows a light system, with the light tokens in `features/landing/landing.css`.
- A visitor's prompt travels only in the URL (`/?prompt=…`) through the Account login's `next`. It is never stored server-side.
- `/database-hosting` is public too (a top-level route, outside `_app`). It sells managed databases with live selling prices from `getDatabasePlanPrices` (databases service, one location, no workspace); when prices fail it shows the sizes without them. Its "Create a database" button goes through the Account sign-up to `/databases/new`.
- The database hosting page keeps all its words in `features/database-hosting/database-hosting-text.ts`, ready for translation (KAA-8). A test checks that the MCP tools it names exist.

## Edge services

- Zone names are unique across Dokkr (`dns_zone.name`). Never host Dokkr's own domains (`RESERVED_DOMAINS` in `features/dns/dns.ts`).
- Load balancer targets are servers only. Label-selector and IP targets would reach other workspaces.
- An uploaded certificate's private key passes only through the in-request stash (`features/certificates/server/private-key-stash.ts`). Dokkr never stores it, not even encrypted.
- Generated passwords (Storage Boxes, database credentials) are stored encrypted and revealed once, then deleted. They never appear in operation input, results or audit events. The reveal is the only decrypt outside `providers/`.
- Storage Box actions are waited on directly. The action poller follows Cloud actions only.
- Backup boxes (`features/backup-boxes`) are Dokkr-owned Storage Boxes in "backups" projects, managed on the operator project page: register an existing box or order one (Dokkr pays; tenants are not billed). Dokkr turns on a daily snapshot plan, and does not keep the main password. A box takes sub-accounts only with pinned host keys (`ssh-keyscan -p 23 uXXXXX.your-storagebox.de` from a Hetzner server). New servers go to the least-full box with a free slot (`pickBackupBox`; at most `MAX_SUBACCOUNTS_PER_BOX` = 100, at most 85 % disk).

## Domain buying

- Registrars sit behind the `Registrar` capability (`providers/registrar/capabilities.ts`). Porkbun and INWX response shapes never leave their provider folders. `registrarFor(tld)` routes: .ee, .fi and TLDs only INWX sells go to INWX; everything else, including TLDs both sell, goes to Porkbun.
- Without registrar keys, development uses the in-memory fakes (`providers/registrar/fake-registrar.ts`). Production refuses with "Domain buying is not configured". Tests inject fakes through `DomainDeps` and never call a registrar.
- Selling price = registrar cost in EUR (`USD_EUR_RATE`, or the operator override in `domain_setting`) + `DOMAIN_MARKUP_PCT` + `DOMAIN_MARKUP_FIXED_CENTS`, rounded up (`sellingCents`, integer maths). Never send registrar costs to the client. Premium names are never sold.
- Domain money is a one-off Stripe invoice, not the hourly ledger: `PlanCost.oneOffCents` (excl. VAT), one invoice line per order (`invoiceLine`) with `automatic_tax` so Stripe Tax adds VAT, billing's `one_off_invoice` row (the Billing page lists it) and a `domain_order` row with the invoice ID and hosted URL. Plans and the UI show prices excl. VAT plus `VAT_NOTICE`. Order status moves only along `canMoveOrder`. Every order has an `orderKey`, so a second execute continues the first or returns its result: one charge, one registration.
- One-off invoices are finalized with `auto_advance: false`: only Dokkr pays them (`chargeOneOffInvoice`), Stripe never charges them later. Their webhooks never touch the monthly payment state (`dokkrInvoice: "one_off"` metadata or a `one_off_invoice` row).
- Charge first. Invoices cannot be authorized and captured later, so in the UI the browser pays the invoice right before confirm (`domains.payForPlan`, 3-D Secure with the invoice's client secret via Stripe.js `handleNextAction`; `usePlannedChange`'s `beforeConfirm`). Execute then finds the order `charged`. Without the browser (MCP, renewals) Dokkr pays off session; a payment that does not go through voids the invoice, so nothing is charged and nothing stays open. A declined renewal gets a new invoice on the next try.
- A browser payment whose plan never runs (closed, rejected, expired, failed early) is refunded, and an invoice left at 3-D Secure is voided, by `settleAbandonedOrders` in the hourly domain job.
- Then the DNS zone (.ee needs answering nameservers), then the registration with an idempotency key, then Hetzner's nameservers. A registrar refusal refunds automatically (`failed_refunded`) with a credit note for the whole invoice (`refund_amount`), never a plain refund, so the VAT records net out. A failed refund becomes `refund_failed` and emails operators.
- Transfers in (`domain.transfer_in`, hidden from tools): the auth code reaches execute only through `domains.confirmTransfer`, which keeps it in memory for that one request (`auth-code-stash.ts`, keyed by plan ID). It is never in the operation input, plan, result, audit log, a table or a log. The `transfer_domain` MCP tool only checks the price and returns a link to the UI; agents never take auth codes. The shared `confirm` procedure does not run transfers.
- A transfer charges first, makes or reuses the zone, then starts the transfer: `quoted → charged → registering → transfer_pending → active | transfer_failed_refunded`. The `domains.transfers` job polls `getTransferStatus` every 30 minutes; Porkbun's `domain.transfer.completed` webhook finishes it sooner. On completion Dokkr records the registration, turns the registrar's auto-renew off and sets Hetzner's nameservers. A failed transfer refunds with a credit note and emails the owners.
- Domains are registered in the owner's own name from `domain_contact`. Dokkr is the GDPR controller. Owner details never go into operation input, results or audit events. Transfer codes are shown once, never stored.
- Dokkr renews by itself 30 days before expiry and keeps the registrar's own auto-renew off. A declined renewal emails owners and retries daily. Reminders go out at 30, 7 and 1 days. A per-workspace cap (`DOMAIN_YEARLY_CAP_CENTS`, operator override in `domain_spend_cap`) limits domain spending over 365 days.
- Porkbun webhooks verify the HMAC of `"{timestamp}.{raw body}"` before parsing and dedupe on the event ID (`registrar_webhook_event`).
- Abuse: operators suspend a domain through the hidden `domain.suspend` operation with a system actor. It deletes the zone's records and keeps the registration.

## Managed databases

- Resources that make up a managed database (server, firewall, volume, primary IPs) carry `cloud_resource.managed_by = "database:<id>"`. Tenant lists hide them (`withoutManaged`), and `getResource` refuses them unless the caller passes `includeManaged: true`. Only `features/databases` passes it.
- The on-server agent dials out to Dokkr only. It runs an allowlist of typed commands from `features/databases/agent-protocol.ts` with argument arrays, never a shell string. Keep the protocol file free of server-only imports: the agent imports it.
- Backups are nightly, not continuous: there is no WAL archive, no point in time and no pgBackRest. One backup is a `pg_dumpall` of the whole cluster, gpg-encrypted on the server with `OFFSITE_BACKUP_PASSPHRASE`, cut into parts of `BACKUP_PART_BYTES` (at most `MAX_BACKUP_PARTS`) and uploaded through presigned URLs into the Object Lock bucket as `databases/<databaseId>/<stamp>.sql.gpg.partNN`. It is kept 30 days, also after the database is deleted. `database_backup` lists them (`server/database-backups.ts`).
- The passphrase and URLs of a backup or restore go only into the sealed agent command. `database.create` refuses while `OFFSITE_*` is not set.
- Restores always create a new database server from one chosen backup. Never restore in place. The weekly test restore loads the newest backup on a scratch server and counts tables and rows.
- Integration tests (`pnpm test:integration`) need Docker. They use Dokkr's own config renderers, never hand-written config.

## Apps & deploys

- Apps run only on app servers: servers launched with `appServer: true` (Docker, Caddy, the Dokkr agent in host mode). The profile lives in `app_server`, not in `cloud_resource.data`. `requireAppServer` refuses other servers.
- Host commands go through the shared agent command queue (`agent_command.app_server_id`). Seal them with `sealHostCommand`: every path in `HOST_COMMAND_SECRET_PATHS` is stored under an `encrypted:<path>` key, which the result wipes.
- Git clone tokens are minted when the agent claims a `deployApp` (`claimHostCommands`) and exist only in that poll response. Never put a clone token, GitHub installation token or GitLab access token in a table, an operation input or result, an audit event or a log. GitLab keeps only its rotating refresh token, encrypted.
- Env var values reach an operation only through the in-memory stash (`apps/server/env-stash.ts`): `apps.setEnv` and the `set_app_env` tool. An agent that replaces or removes a variable, or sets one whose name looks like a secret (`looksSecret`) or can run code (`runsCode`), waits for a person; the values then stay in memory until the plan expires (15 minutes), and a restart of Soroi Deploy drops them. The UI and agents get key names only. There is no reveal.
- App servers clean their own disk (`pruneImages`, `freeDiskForBuild` in `agent/src/host/app-lifecycle.ts`): after every finished deploy they keep per app the images containers use plus the newest others up to `KEEP_IMAGES_PER_APP` (2: live and one earlier version for a rollback), and cap the build cache at 2 GB. A build or pull on a disk at 80 % or more first does the same and empties the build cache. Both run in the build lane, so they never race a deploy or rollback. Rollbacks to older deployments fail with "no longer on this server".
- One deployment per app builds at a time. `queueDeployment` locks the app row, cancels older queued ones and dispatches the newest. Status moves only forward (`deployment-state.ts`); live → superseded when a newer one goes live.
- Webhooks verify before they parse: GitHub with the HMAC of the raw body, GitLab with the app's own hook token (stored hashed). Duplicate deliveries and repeated commits queue nothing. Commit statuses are posted after the response and are best effort.
- GitHub push replays: the HMAC covers the body but not `X-GitHub-Delivery`, so a recorded push can come back with any delivery ID. Dokkr checks the signed `repository.pushed_at`: a push older than 15 minutes (`GITHUB_PUSH_MAX_AGE_MS`) queues nothing, and a push of a commit that has a deployment created after that push time (2 minutes skew) queues nothing. A later push of the same commit (a force push back to it) still deploys. Do not compare commit ancestry: it needs a GitHub call in the webhook and refuses real rollbacks by force push. GitLab signs nothing and sends no push time; its per-app token is the only protection.
- CI deploy tokens and GitLab hook tokens are stored as `hashToken` hashes and shown once.
- Workspace CI tokens (`ci_deploy_token`, `apps/server/ci-tokens.ts`, Settings page): one token for several apps. The `/api/deploy` body names the app (`app`: slug or ID), looked up only in the token's workspace (another workspace's app is 404), and the token's `appIds` must list it (else 403). The UI preselects the workspace's image apps. Tokens are made, re-scoped and revoked by a person in the UI (tRPC, step-up for create and re-scope, `recordEvent`), never through the operations engine: operation results are stored, so they cannot carry a new token. Revoke keeps the row. An app token may send `app`, but only its own.
- `app.connect_ci` (tool `app_connect_ci`) is the one operation that makes a token: an app's deploy token, minted inside execute and written straight to a GitHub Actions secret (sealed box to the repository's public key, `providers/github/sealed-box.ts`) through an installation token scoped to that repository and `secrets: write`. Its result holds only the repository and secret name. It is sensitive, so an agent's plan waits for a person. GitHub is written first, so a refusal leaves the old token working.
- `app.change_source` (tool `app_change_source`) switches an app between building git on the server and running CI images. It keeps the repository fields, the GitLab hook and the deploy token, so switching back is one step, and it never mints a token (operation results are stored). Pushes, GitLab hooks and runtime patch builds act only on apps whose `sourceMode` is git, whatever the live deployment was built from.
- Image apps take only `startCommand` from their build settings: it replaces the CMD of every image. CI builds the image, so build mode, root directory, Dockerfile path and build command do not apply. The Settings tab hides them and `app.update_settings` refuses changes to them (equal values pass). They stay stored for a switch back to git. The build patch schema has no defaults, so a patch never resets the fields it does not name.
- A switch to images decides the start command (`source.startCommand` keep or clear) and the plan names it. Default: clear when Railpack built the live version (or the build mode is railpack without a known build), because Railpack bakes its start command in and it does not fit a CI image. A cleared command waits in `app.build.gitStartCommand`; the switch back to git restores it unless a newer start command was set meanwhile.
- Image apps with `deployOnPush` off: the CI hook only stores the image in `app.pending_image`; `deploy_app` deploys it and names it in its plan. The image stays there until a deployment of it goes live (`finishDeployment`), so a failed deploy can run it again. Git apps with it off still deploy CI hook images at once.
- Domains with `dns: "dokkr"` run the DNS operations inside `app.add_domain`. Dokkr deletes only the records it made (`app_domain.managed_records`) and only while they still point at the app's server. Every domain change re-sends the server's full route table (`applyRoutes`).
- Tests never call GitHub, GitLab or Hetzner: inject `fetch` into the provider clients and use the fake Hetzner.
- `enqueueSealedCommand` stamps each command with `clock_timestamp()`, so commands queued in one transaction keep their order in an agent lane.
- Public ports (`app.publicPorts`, host protocol 9; an agent's change waits for a person): raw TCP or UDP ports Docker publishes on the same port of the server, past Caddy, for media and game servers (LiveKit). One app per port and server (`assertPortsFree`); 15432 and ports below 1024 stay the server's, except 25 for an app that receives mail. Docker cannot publish a port twice, so the agent stops such an app's old container before the new one starts: those deploys have a short downtime, and a failed deploy leaves the app down. The server's firewall must allow the ports; Soroi Deploy does not open them.
- Moving an app (`app.move`, tool `move_app`, `apps/server/app-move.ts`): an `app_move` row that a driver advances phase by phase after each host result and in the `app-moves` job. The phases come from `movePhases` and the next step from the pure `decideMove` (`apps/app-move.ts`). Before the cleanup phase every failure rolls back: the app runs on the old server again and what the move made on the new server goes. After it, a failure waits for a retry (`move_app` again with the same server).
- A move's files (pg_dump, tar of the volume) travel gpg-encrypted with a per-move passphrase through Dokkr's relay `/api/agent/move-file/:moveId/:kind` (`apps/server/move-files.ts`): agent token plus a per-move transfer token, the right server and phase only. Never through Object Storage: the offsite bucket is Object Lock (COMPLIANCE), so a transfer object could not be deleted, and no other key may reach an app server. Dokkr deletes the files when the domains move or the move rolls back.
- While an app moves, its deploys wait (`moveHoldsDeploys` in `advanceQueue`) and app and database changes refuse (`assertAppNotMoving`). Host protocol 5 adds the move commands and `removePostgres`; Dokkr stores each agent's `hostProtocol`, and `app.move` refuses servers below 5.
- Live app data in the UI (CPU, memory, deploy status, the recent deploys feed) comes from the `apps.watchStack` subscription, which writes into the `apps.stack`, `apps.list` and `apps.recentDeployments` caches (`use-live-apps.ts`). Do not poll apps queries. A deploy log comes from `apps.logs`; its status changes invalidate the apps queries.
- Home shows one card per server (`home/components/StackServerCard.tsx`): a CPU gauge, memory and disk bars, and the apps as chips that link to their pages. Managed databases get a small card. Above the cards one health line (`stackHealth` in `home/components/stack-health.ts`) says what needs attention first: a down app, then a server that does not run, then the busiest server, then deploys.
- Load colors come from `loadColor`: ion below 50 %, blending to flare up to 75 % and to danger up to 90 %. A server's color follows its CPU; memory counts from 80 % and disk from `DISK_WARNING_PERCENT`, because a full-ish disk is normal and a busy CPU is not. The card's edge and glow take that color.
- Old `/?focus=…&app=…` links still open Home; the parameters are ignored.
- `scripts/dev/seed-apps.ts` seeds two app servers, four apps with domains and their deploys, an extra disk on apps-fsn-1, a Storage Box, two zones (one points at apps-fsn-1) and a shared Postgres on apps-fsn-1 with databases for shop and guestbook, for the pilot user. It runs only with `APP_ENV=development` and skips a zone name that already exists.

## App networks

- Each app runs on its own Docker bridge network `dokkr-app-<slug>` (`agent/src/host/app-network.ts`), so a compromised app cannot reach another app's containers: Docker drops traffic between bridge networks. Caddy runs on the host and reaches every network; apps still reach each other only through their public domains, like anyone on the internet. Outbound internet works as before.
- The shared Postgres joins an app's network only while the app has a database or access to another app's database. Dokkr sends `app.sharedDatabase` (`hasSharedDatabase`) in every `deployApp` and `rollbackApp`; the agent connects or disconnects Postgres before the release command runs. A command without the field (queued before it existed) connects Postgres, as before. A recreated Postgres container rejoins the app networks of the old one.
- The agent creates the network at the app's first deploy, with a /24 from `APP_NETWORK_POOL` (172.20.0.0/14, 1024 networks) that no Docker network or host route uses. Docker's default pools would allow only about 30 networks per server. When the host routes cannot be read, Docker picks. A private network attached to the server later must not overlap the pool. `removeApp` deletes the network.
- Never put two apps on one network, and never put an app on the `dokkr` network. It holds only Postgres and, until their next deploy, app containers started before app networks.
- Existing apps move at their next deploy, rollback or restart deployment: the new container starts on the app's network and the usual swap moves Caddy, so there is no extra downtime. `pnpm apps:own-networks --apply` (`scripts/ops/move-apps-to-own-networks.ts`) queues a restart deployment of every live app that has no deploy on its way. A plain container restart (`app_restart`, `docker restart`) keeps the container on its old network.

## Shared Postgres on app servers

- `features/app-databases` owns it: one `dokkr-postgres` container per app server (`app_postgres`), one database and role per app (`app_database`), and restored copies (`app_postgres_restore`). Its host commands live in `apps/host-protocol.ts` (protocol 3: SFTP backups, 4: locked copies, 5: `removePostgres`; 7 adds `uploadAppData` for app folders; 8 adds `grantDatabaseAccess` and `revokeDatabaseAccess`). Dokkr holds them back from agents that report an older `hostProtocol` (`heldBackTypes`), because an unknown command or shape breaks an old agent's poll.
- Postgres publishes only on the server's `127.0.0.1:15432` (`SHARED_POSTGRES_HOST_PORT`), never on a public address. Its own network is `dokkr`; it also joins the network of each app with a database, where that app reaches `dokkr-postgres:5432` (see "App networks"). People reach it over SSH: database apps through the loopback port, psql through a tunnel to the socket in `/var/lib/dokkr/postgres/run`. Loopback connections arrive from the dokkr network's gateway. pg_hba allows `samenet` (every network the container is on) and the socket with scram only, so no subnet list needs updating. The superuser logs in only over the socket, as peer.
- App roles are NOSUPERUSER, NOCREATEDB and NOCREATEROLE and own only their database. `CONNECT` is revoked from PUBLIC on every database, `postgres` and `template1` included.
- One app may use another app's database on the same server (`app.share_database`, tool `share_app_database`; table `app_database_access`). It gets its own login role with `CONNECT` (and `CREATE` with `allowCreate`) and the URL in one env var (`envKey`, default `DATABASE_URL`; never a `PG*` key, and not a key the app's own database sets). The role owns no tables: the owning app's migrations or the database owner grant table rights. Dokkr never grants on tables.
  - A role that exists but that Dokkr does not know (made by hand) is adopted: new password, the app role's limits. The agent refuses a superuser and a role that owns a database.
  - `app.unshare_database` is destructive: the agent gives what the role owns in that database to the database owner (`REASSIGN OWNED`, `DROP OWNED`), then drops the role. No data is deleted.
  - `app.remove_database` refuses while other apps use the database. `app.move` refuses both sides: a database stays on its server.
- Database passwords, the backup sub-account password and the cipher pass go only into the sealed host-command paths (`password`, `backup`), the app's encrypted env and the one-time reveal (`app_database_reveal`). Never into an operation input or result.
- The agent runs setup and role commands in its build lane, so they finish before a deploy queued after them. Backups and restores have their own lane. A new app with a shared database gets its env before its first deploy is queued (`app.create` with `database: "shared"`, or the bundle steps app → `app.add_database` → `app.deploy`).
- The image `dokkr/postgres:<version>` is the official image plus pgBackRest from the PGDG apt repository, built once on the server. One cipher pass per server. The `shared-postgres-backups` job queues a weekly full and a daily diff. Postgres archives WAL continuously.
- **Backups go to the server's own Storage Box sub-account, never to Object Storage.** Threat model: tenants have root on app servers, so anything delivered there is theirs to read. Object Storage keys are project-wide and cannot be scoped, so one leaked key would open every tenant's backups. Managed database servers get only presigned URLs for their nightly copy. Never send `OFFSITE_*` or any project-wide credential to an app server; `postgresBackupRepoSchema` is strict and a test checks that no host command has a field for it.
- Each app server gets one sub-account (`backup_account`, feature `backup-boxes`) in a Dokkr-owned backup box: home folder `dokkr-pg/<appServerId>`, SSH only, not reachable from outside Hetzner, its own generated password stored encrypted. pgBackRest writes over SFTP (port 23) to `/postgres` in that folder. So root on one server reaches only that server's backups.
- pgBackRest logs in with a key only, and the Storage Box API cannot install keys on sub-accounts. So the agent makes an RSA key pair on the server and uploads the public key once with the sub-account password (ssh runs the agent binary as `SSH_ASKPASS`; the password sits in a root-only file only during the upload). Host keys are pinned: the agent writes `known_hosts` from the box's `hostKeys` and pgBackRest runs with `repo1-sftp-host-key-check-type=strict`.
- `postgres.reset_backup_access` resets the sub-account password and bumps `credentialVersion`, so the agent makes a new key and replaces `authorized_keys`. On an instance without a sub-account (no backups, or the old Object Storage repository) it creates one: the agent runs `stanza-create` on the new repository and takes a fresh full backup. Old Object Storage backups are not reachable after the move.
- The `backup-account-purge` job finds sub-accounts whose server is gone, sets `purgeAfter` to the backup retention, then deletes the sub-account. Hetzner keeps a deleted sub-account's files, so the operator console lists those folders for cleanup.
- Restores never touch the live instance: they go into the side container `dokkr-postgres-restore` (default bridge network, no archiving). A database leaves it only as a new database owned by the app's role (`postgres.copy_database_from_restore`).
- `postgres.remove_instance` removes an instance only while it has no database and no restored copy (`instanceRemovalBlocker`); the agent checks again before it deletes `/var/lib/dokkr/postgres`. The `app_postgres` row goes when the agent reports. The server's backup sub-account then gets `purgeAfter` = the retention, like a gone server's. A later instance on that server takes the account back (`keepBackupAccount`) with a fresh repository path, because the old repository has another cluster and cipher pass.
- A new instance must fit in memory: `defaultPostgresMemoryMb` (an eighth of RAM, 256 MB to 2 GB) plus the apps (measured use, else their limit) plus `SYSTEM_RESERVE_MB`. `app.delete` refuses while the app has a shared database.
- `project.setup` takes `database: "none" | "shared" | "dedicated"`. The old booleans still parse: true is dedicated. A shared database needs an app.

## App buckets

- `features/buckets`: Object Storage buckets (`bucket.create`, `bucket.delete`) and one bucket per app (`app.bucket_attach`, `app.bucket_detach`). Hetzner has no Cloud API for buckets; Dokkr calls S3 itself (`providers/object-storage/app-storage.ts`), one endpoint per location (fsn1, nbg1, hel1).
- The keys are the global `APP_BUCKETS_S3_*` setting, from a separate Hetzner project that holds only app buckets. Never the `OFFSITE_*` keys. Read them only through `appBucketCredentials()`, so a per-server source can replace it.
- These keys open every bucket in their project and app servers receive them. This is the one project-wide credential that may reach an app server, so every bucket procedure, operation and the deploy env serve only workspaces with the platform owner (`bucketsAllowedForUser`, `bucketsAllowedForWorkspace`). Everyone else gets NOT_FOUND and no keys.
- The `bucket` table decides which workspace owns a bucket, never the S3 listing.
- The deploy builds the S3 env from the attachment at dispatch (`appBucketEnv` in `buildCommand`), so new keys apply on the next deploy. The app's own env vars with the same names win.
- `pnpm s3:fake` serves a fake Object Storage on port 4020 for development (`APP_BUCKETS_S3_DEV_ENDPOINT`). Production refuses that variable.
- Object Storage has no price in `/pricing`, so Soroi Deploy cannot quote it. The first bucket starts the project's base fee: its plan sets `cost.billedSeparately` and shows "Billed separately", never "Free". Later buckets add no base fee and say so.
- A full location answers 507 `InsufficientCapacity`. `bucket.create` turns it into a refusal that names the location.

## App logs

- `features/app-logs` stores what app containers print. The host agent (`agent/src/host/app-log-shipper.ts`) follows each running container with `docker logs --follow --timestamps` and posts batches to `/api/agent/app-logs` about once a second. Dokkr never pulls logs from a server.
- The agent keeps a cursor per container in `/var/lib/dokkr-agent/app-log-cursors.json` and sends a failed request again with the same batch IDs. `app_log_batch` drops a repeat. So a retry or an agent restart neither loses nor repeats lines.
- The agent scrubs lines before they leave the app server: values of the container's secret-looking env vars (`runtimeSecretValues`) and URL passwords. Never send app env values to Dokkr for this.
- Only apps on the calling server take lines. A deployment ID from another app is dropped.
- Levels come from the text (`detectLevel`: JSON loggers, logfmt, level words, stack traces). Indented lines under an error stay errors. The stream never sets the level. "dokkr" lines (exits, out of memory, skipped lines, stops by Dokkr) carry their own level.
- Retention: `RETENTION_DAYS` (7) and `MAX_LINES_PER_APP`, pruned hourly by `app-logs-prune` in chunks. An app that prints faster than the agent keeps loses its oldest buffered lines, with a "skipped" line.
- `app_log_line` uses a bigint identity key on purpose: it orders lines with the same timestamp and is the page and tail cursor.
- The Logs tab reads filters from the URL (`q`, `level`, `stream`). The route loader prefetches the first page; `appLogs.tail` adds new lines. The scroller is `flex-col-reverse`, so the first paint already shows the newest line and no script scrolls it.
- `scripts/dev/seed-app-logs.ts` seeds a day of logs for the pilot user's apps through the real ingest.

## Vulnerabilities

- `features/vulnerabilities` watches public feeds (CVE.org, GitHub repo advisories, Ubuntu and Arch notices, CISA's exploited list) for the products in `server/watch-list.ts`. It never scans app code. The feeds live in `providers/vulnerability-feeds`; tests pass a fake `fetch`.
- Libraries have no list: critical advisories and malware from GitHub's advisory database count for every npm, crates.io and Packagist package with `MIN_DOWNLOADS` or more. Never add per-package or per-language lists.
- Products are matched by vendor and product name only, never by the description.
- The page and Telegram show only critical patches: a critical CVE, exploited in the wild, or a malicious release. One patch per product line: the newest release folds older patches of the same major version into it (`groupAlerts`).
- The data is the same for every user (`protectedProcedure`). Reading the page records the visit; patches added after the previous visit (more than 30 minutes ago) are marked new. Home shows the last week's critical patches (`vulnerabilities.recent`) and records no visit.
- The first scan of a feed records it and sends no Telegram message. The job is `vulnerabilities.scan`, every 30 minutes; `pnpm vulnerabilities:scan` runs one now.
- The copy-for-AI prompt names only tools in the MCP registry (`PROMPT_TOOLS`, checked by a test). No tool runs commands on a server, so the prompt asks the agent for server commands instead.

## Security alerts

- Audit events in `ALERT_EVENTS` and `ALERT_OPERATIONS` (`audit/server/security-alerts.ts`) email every address in `OPERATOR_EMAILS`: a new browser in Deploy, SSH logins with a new key, from a new IP or without a key (`sshLoginReason`; the release key may come from any IP), changed security files, a new server, SSH key, token or firewall change, a changed app source, a deleted DNS record or zone, a revealed or rotated database password, a changed approval level, a new git connection, a silent server and failed or skipped nightly copies. `SENSITIVE_ALERT_OPERATIONS` alert only when the plan was `sensitive`: replaced or secret env vars, a replaced or mail, NS, CAA or TXT DNS record, and a database opened to the internet. Keep the lists there and short: a new app, a deploy and a new plain variable send nothing. Each event sends its own e-mail; nothing groups them, so one operation with five variables is one e-mail and five operations are five. `recordEvents` sends it in the background after the insert; a failed send only logs. Signals that are not audit events yet get an event, so they alert through the same list. `alertEmail` (`audit/server/alert-email.ts`) writes the text per event type: names instead of ids, the apps on the server, links to the pages. A new alert type gets its own case there.
- Host agents send `hostMetrics.security` (optional, no protocol bump): sshd "Accepted" logins of the last 15 minutes and sha256 hashes of authorized_keys, the sshd config, local sites and the agent binary. `watchHostAgent` (`apps/server/host-security.ts`) records new logins (`app_server.last_ssh_login_at`), changed files after the first report (a self-update to the served binary is skipped) and the agent's return after a silence.
- The client IP is the last `X-Forwarded-For` entry, the one Caddy sets (`clientIp`).

## Patching

- `features/patching` decides per vulnerability card and per server or app how a fix happens (`cardFix`, `planRuntimePatch`, `readyPatches` in `patching.ts`, pure and unit-tested). Keep the decisions there.
- Automatic, no downtime or a zero-downtime redeploy: Ubuntu security updates, and Docker and Caddy releases within their pinned major (unattended-upgrades, `apps/engine/host-patching.ts`; the agent writes these files at every start, pins first). Railpack runtimes whose request is the release line itself (`requestScope`, e.g. Node "22") get a `patch` deploy of the live commit from the hourly `patching.check` job, one try per app and target, at most `MAX_PATCH_BUILDS_PER_SERVER` per server per run.
- Ready, needs a confirm: a shared Postgres minor update (`patch.postgres`, `ensurePostgres` with `refreshImage`, restarts Postgres) and a restart for installed updates (`patch.reboot`). Both plans are destructive, so a person confirms in the UI and MCP plans wait for approval. Servers still restart by themselves at 04:00 when updates need it.
- Your app: libraries in app code (React, Vite, TanStack, Laravel), runtimes a repo pins exactly, Dockerfile base images and pushed images. Dokkr never reads or changes app code; the card says so and keeps the copy-for-AI prompt.
- Dokkr reads only what it runs: the agent's host facts (`hostFactsSchema`: watched source packages, kernel, reboot flag, unattended-upgrades runs from apt's history log, about once an hour) and the runtimes of the images it built (`runtimeFactSchema`, from Railpack's info file and the image env). Only agents that send host facts know `refreshImage`, so `patch.postgres` refuses servers without them.
- `patch_event` records every patch (`os`, `runtime`, `postgres`, `reboot`); automatic ones also record a `patch.applied` audit event, which the "applied automatically this week" note links to. Release lines come from endoflife.date (`providers/endoflife`, table `release_line`); tests pass a fake.

## Hetzner

- Cloud API: `https://api.hetzner.cloud/v1`. Storage Box API: `https://api.hetzner.com/v1`. Both use project Bearer tokens.
- Rate limit: 3600 requests per hour per project. Get clients only from `createProjectClients` (one rate limiter per project). Never call `fetch` on Hetzner directly. Background work uses `client.withPriority("background")`.
- Poll actions with `getActions` (batched `GET /actions?id=`). Do not use the per-resource action endpoints or list-all-actions.
- Pagination follows `meta.pagination.next_page` with `per_page=50`. Never read the `Link` header.
- Billing maths uses the exact price strings with `decimalToCents(value, quantity)`. The rounded `*Cents` fields are for display only.
- After `pnpm hetzner:types`, run `pnpm typecheck`. The resource mappers fail to compile when Hetzner changes a shape. That is intended.
- Lists and details read from the mirror tables. Write through to Hetzner, then update the mirror.
- Use `location`, not `datacenter` (`/datacenters` returns 410). Use `deprecation`, not `deprecated`. Server type availability comes from `server_types[].locations[]`.
- Robot (dedicated servers) is out of scope.

## Production

- `platform/env-schema.ts` holds the server env schema and `productionEnvProblems`: with `APP_ENV=production` Dokkr refuses to start on a fake, a test key, a sandbox registrar, a weak secret, a half-set integration, or no `OPERATOR_EMAILS` or `RESEND_API_KEY`, because security alerts need both. Messages name the variable, never the value. `env.ts` only passes `process.env` in.
- Every fake or dev-only fallback works only with `APP_ENV=development`. When you add one, add its production refusal to `env-schema.ts` or a check in code, and a test in `platform/production-safety.test.ts`.
- App servers and managed databases refuse to launch in production while the agent binary is not built.
- Dev seeds (`scripts/dev/*`) call `requireDevelopment(env.APP_ENV)` before they touch the database.
- Security headers live in `platform/security-headers.ts` (nitro `routeRules`, plus `server-plugins/security-headers.ts` for error responses). A new outside origin for scripts, frames or `fetch` goes into the CSP and its test. No CDNs: fonts are bundled.
- Errors go to Soroi Monitor and feedback to Soroi Issues, only on soroi.dev (`@soroi/suite/telemetry-client`, `telemetry-server`). What goes to `console.error` is reported too, by the SDK. Every event passes `scrubReport` (`platform/report-scrub.ts`). Never attach tRPC input or request bodies: they carry env values and passwords.
- `/api/health` returns only up/down facts (database, agent). Never versions, hosts or error text. `platform/live-health.ts` builds it for the route and the superadmin overview.
- Background jobs report each run to `onRun`. The nitro plugin writes it to `background_job_run` (at most once a minute per job unless it failed) for the superadmin health view.
- Deploys: GitHub Actions "Deploy" runs `ops/deploy.sh` on the server as user `dokkr` (build next to the live one, agent, migrate, swap, pm2 reload, health check). Runbook: `docs/deploy.md`. Caddy keeps no access log, because URLs carry the landing prompt and OAuth codes.
- Dokkr's own database is backed up with pgBackRest (`scripts/ops/own-postgres-config.ts`). Monthly restore check: `ops/backup-check.md`.

## Tests

- Unit tests sit next to the code as `*.test.ts`. `scripts/**/*.test.ts` run as unit tests too. Tests against the fake Hetzner drive time with `createManualClock()`. They never use real timers.
- Database tests are `*.db.test.ts`. They run in the `db` Vitest project, one file at a time, and skip when `TEST_DATABASE_URL` is unset. Build the test database with `drizzle-kit migrate`, never `push`. A test deletes only the rows it created and does not assume it owns the database.
- The test database also holds Account's `auth` schema. Make people and workspaces only with `features/accounts/server/identity-test-people.ts` (`createTestMember`, `createTestWorkspace`, `addTestMember`, …): it runs `@soroi/auth`'s migrations once per file. Delete them with `deleteTestIdentity` and end with `closeTestIdentity`.
- `pnpm hetzner:fake` serves the fake Hetzner API on port 4010. Set `HETZNER_API_BASE=http://localhost:4010/v1` to use it in dev.

## Keep in sync

- `src/features/locations/locations.ts` lists the Hetzner locations. Update it when Hetzner adds or removes one.
- The `@soroi/auth` options in `features/accounts/server/auth.ts` (cookie name and domain, roles, pages) match the other suite apps (`apps/analytics`, `apps/translate`).
- `USER_ID_COLUMNS` and `ACTOR_COLUMNS` in `accounts/server/identity-import.ts` list every column with a user id. Add a new one there until the import has run in production.
- `ops/build-agent.sh` repeats the `bun build` flags of the `agent:build` script.
- The linked packages (`@soroi/auth`, `@soroi/mcp`, `@soroi/suite`, `@soroi/ui`) are installed in `ops/mvp/deploy.sh`, `ops/mvp/switch.sh` and `.github/workflows/deploy-release.yml` (repo root).
- `AUTH_SECRET` is the same value in Deploy and Account. `DEPLOY_RELAY_SECRET` too: Account signs Deploy's relay tokens and `/unlock` tickets with it, and both sign their browser cookies. Other apps never get it, because every app holds `AUTH_SECRET`.
- Node 24.22.3 is in `.nvmrc`, `package.json` `engines`, `ops/server-setup.sh` and `ops/mvp/switch-env.sh` (`@soroi/auth` needs Node 24.7+). Bun 1.4.4 is in `.github/workflows/ci.yml` and `ops/server-setup.sh`.
- The superadmin email is in `features/accounts/server/superadmin.ts`, `docs/deploy.md` (7.8) and `.env.example`.
- The app port 3020 is in `ops/pm2.config.cjs`, `ops/caddy/Caddyfile` and `ops/deploy.sh`.
- Dokkr's port on its app server, 3009, is in `ops/mvp/pm2.config.cjs`, `ops/mvp/deploy.sh`, `ops/mvp/switch-env.sh` and `docs/mvp.md` (with `/etc/dokkr/local-sites.json` on the server).
- Caddy's fallback headers (`ops/caddy/Caddyfile`) are a subset of `SECURITY_HEADERS`. Change both.
