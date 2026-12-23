# @soroi/auth — notes for coding agents

Server-only, framework-agnostic auth. No UI, no client SDK, no runtime dependencies. Full docs: https://auth.soroi.dev/llms-full.txt

## Rules

- Call the package only from server code: server functions, server actions, route handlers, server loaders. Never import `~/auth` or `@soroi/auth` into browser code. Pages import `AuthError` and `messages` from `@soroi/auth/errors` (no server code).
- Everything that changes something must run in a POST request (TanStack `createServerFn({ method: "POST" })`, a Next.js server action, a POST route). The package refuses changes over GET (`forbidden_origin`).
- Follow the app's own file layout. The config can live in any server-only module (`src/auth.ts`, `lib/auth.ts`, …); page paths go in `pages`; `basePath` (default `/auth`) is where the routes mount.
- Handle `reauth_required`: sensitive changes (e-mail change, add, main and remove, first password, unlink, delete, provider link, `tokens.create`, `twoFactor.setup`) need a sign-in in the last 15 minutes. Ask for the password and call `auth.account.reauthenticate({ password })` (or `{ code }` when two-factor is on) or pass `password` to the call; users without a password sign in again.
- `pages.signIn` must handle `?verified=1` ("E-mail confirmed, sign in") and `?verified=reset` ("E-mail confirmed, choose a password", linked to the reset form): a verification link opened in another browser only verifies, and drops the password that was set before.
- Show `email_unavailable` and hide sign-up and reset when no e-mail is set up (`email: false`).
- MCP clients sign in through `createOAuthServer` (docs: MCP sign-in). Do not write OAuth server code by hand.
- The app owns every page: login, sign-up, forgot password, reset password, two-factor code, settings, invite. The package never renders HTML.
- Functions that change something return `{ ok: true, ... } | { ok: false, error: AuthError }`. Show `error` in the app's own words. Do not show raw codes to users.
- Read functions (`user`, `session`, `sessions.list`, `workspaces.members`, …) return data and throw `AuthException` (`code: "not_signed_in"`) without a session.
- Redirect flows (Google, GitHub, e-mail links) send errors to `pages.error` as `?error=<code>`. The page that `pages.error` points to must read `error` from the query string.
- Use `result.redirectTo` after `password.signIn` and `twoFactor.verify`. It is safe: a path on this site, or a full URL on one of `trustedOrigins`. Open full URLs with a page load (`window.location.assign`), not the router.
- Do not add better-auth, lucia, next-auth, arctic, oslo, jose, bcrypt or a client auth SDK. Do not write session or cookie code by hand.
- Do not loosen security: keep `rateLimit` on outside tests, keep `verifyEmail` on unless the user asks, never set `trustedOrigins` to origins the app does not control, never put `devLogin` in production config.
- Run `bunx --bun soroi-auth doctor` after setup and report the redirect URIs it prints.
- Do not name a file `src/server.ts` in TanStack Start; that name is its server entry.

## Setup

```ts
// a server-only module, e.g. src/auth.ts or lib/auth.ts
import { createAuth, google, github, password, allowlist, resend, pg } from "@soroi/auth";

export const auth = createAuth({
  url: process.env.BASE_URL!,            // public URL; https in production
  secret: process.env.AUTH_SECRET!,      // ≥32 chars: `bunx soroi-auth secret`
  db: process.env.DATABASE_URL!,         // Bun. Node: pg(pool) | postgresJs(sql)
  framework: tanstackStart(),            // or nextjs(), or leave out and use auth.withRequest(request)
  appName: "Acme",
  methods: [password(), google(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET)],
  access: "open",                        // "closed" | allowlist("a@x.dev, @team.dev") | (email) => boolean
  email: { from: "Acme <no-reply@acme.dev>", send: resend(process.env.RESEND_API_KEY) },
  pages: {
    signIn: "/login", afterSignIn: "/app", afterSignOut: "/", error: "/login", verified: "/app",
    resetPassword: "/reset-password", twoFactor: "/login/two-factor", acceptInvite: "/invite",
  },
  // optional modules:
  twoFactor: true,
  workspaces: { roles: ["owner", "admin", "member"] },
  tokens: { prefix: "acme" },
  onUserCreated: async (user, tx) => { /* same transaction as the user insert */ },
});
```

Connect the framework. Mount the routes on `<basePath>/*` and call the API from POST handlers:

| Framework | Adapter | Mount `/auth/*` | Changes run in | Guard |
| --- | --- | --- | --- | --- |
| TanStack Start | `tanstackStart()` from `@soroi/auth/tanstack` | `createFileRoute("/auth/$")({ server: { handlers: auth.routes } })` (1.131: `createServerFileRoute("/auth/$").methods(auth.routes)`) | `createServerFn({ method: "POST" })` | `beforeLoad` → server fn → `auth.user()` |
| Next.js 15+ | `nextjs()` from `@soroi/auth/next` | `app/auth/[...auth]/route.ts`: `export const GET = auth.handler; export const POST = auth.handler;` | server actions | server component: `await auth.requireUser({ next: "/page" })` |
| Hono | none | `app.all("/auth/*", (c) => auth.handler(c.req.raw))` | POST route: `const api = auth.withRequest(c.req.raw)`; return `api.headers` | middleware: `auth.withRequest(c.req.raw).user()` |
| Any (web Request) | none | send `/auth/*` to `auth.handler(request)` | POST handler with `auth.withRequest(request)`; copy `api.headers` (Set-Cookie) to the response | `auth.withRequest(request).user()` |

Sessions last 365 days (`session.days`, at most 400) and renew once a day when used. Reads renew too, so copy `api.headers` to the response after every `withRequest` call, reads included. Inside a TanStack Start request: `sendCookies(api.headers)` from `@soroi/auth/tanstack`.

Next.js server components only read (`user`, `session`, `requireUser`); they cannot set cookies.

Routes it serves (all redirect, none render):

| Route | Use |
| --- | --- |
| `GET /auth/google?next=/x`, `GET /auth/github?next=/x` | Login button links |
| `GET /auth/google?link=1&next=/settings` | Link a provider to the signed-in user |
| `GET /auth/{google,github}/callback` | Register this as the redirect URI |
| `GET /auth/verify?token=` | Sign-up, e-mail change and extra e-mail links |
| `POST /auth/sign-out` | `<form method="post" action="/auth/sign-out">` |
| `POST /auth/revoke` | A phone or desktop app signs out: ends the API token in its `Authorization: Bearer` header |
| `GET /auth/dev?next=/x` | Dev login (`devLogin`), local hosts only |

## API

```ts
auth.user(): Promise<User | null>
auth.session(): Promise<{ user, session, scopes? } | null>
auth.requireUser({ next? }): Promise<User>       // redirects to pages.signIn?next= (adapter) or throws not_signed_in
auth.signOut()

auth.password.signUp({ email, password, name? })  // → { ok, next: "verify_email" | "signed_in" }
auth.password.signIn({ email, password, next? })  // → { ok, next: "signed_in" | "two_factor", redirectTo }
auth.password.requestReset({ email })             // always { ok: true }
auth.password.reset({ token, password })          // token from pages.resetPassword?token=
auth.password.resendVerification({ email })       // always { ok: true }

auth.account.reauthenticate({ password })        // opens a 15-minute window for sensitive changes
auth.account.changePassword({ current?, next })
auth.account.changeEmail({ email, password? })    // link must be opened while signed in as this user
auth.account.emails()                             // { main, extra, pending }; extra ones sign in with the password and accept invites
auth.account.addEmail({ email, password?, next? }) // link must be opened while signed in as this user
auth.account.makeMainEmail({ email, password? }) / removeEmail({ email, password? })
auth.account.linked()                             // { hasPassword, accounts }
auth.account.unlink({ provider, password? })
auth.account.delete({ password? })

auth.sessions.list()                              // each has current: boolean
auth.sessions.revoke({ id })
auth.sessions.revokeOthers()

auth.twoFactor.status()                           // { enabled, recoveryCodesLeft }
auth.twoFactor.setup({ password? })               // { secret, uri } → draw uri as a QR code
auth.twoFactor.enable({ code })                   // { recoveryCodes } → show once
auth.twoFactor.verify({ code })                   // sign-in step on pages.twoFactor → { redirectTo }
auth.twoFactor.disable({ code })
auth.twoFactor.regenerateRecoveryCodes({ code })

auth.workspaces.current() / list()
auth.workspaces.requireMember({ role?, workspaceId? }) // { user, session, workspace, role }; throws forbidden
auth.workspaces.create({ name }) / switch({ workspaceId }) / rename({ name }) / delete()
auth.workspaces.members() / setRole({ userId, role }) / removeMember({ userId }) / leave() / transferOwnership({ userId })
auth.workspaces.setEmail({ email })               // which confirmed e-mail members see; null follows the main one
auth.workspaces.invite({ email, role }) / invites() / revokeInvite({ email })
auth.workspaces.inviteInfo({ token })              // works signed out
auth.workspaces.acceptInvite({ token })            // must be for a confirmed e-mail of the signed-in user

auth.tokens.create({ name, scopes?, expiresInDays?, workspaceId?, password? }) // { token } → show once
auth.tokens.list() / revoke({ id })
// Bearer tokens: auth.session() returns { session: { method: "token" }, scopes }.
// Tokens only read through the package (user, session, workspace reads in their own workspace).
// The package does not check scopes: check session().scopes in your API routes.

auth.handler(request) / auth.routes / auth.withRequest(request) // + .headers with Set-Cookie, also after reads
sendCookies(api.headers)                          // @soroi/auth/tanstack: adds them to the current response
auth.users.create({ email, password?, name?, emailVerified? }) / get(id) / byEmail(email) / setPassword(id, pw) / delete(id)
auth.invites.send({ workspaceId, invitedBy, email, role, next? }) // no request: you check invitedBy first
auth.migrate() / auth.doctor() / auth.settled()   // settled: wait for background e-mails (tests)
```

Workspace functions act on the session's active workspace unless `workspaceId` is given.

## Error codes (`AuthError`)

`invalid_input invalid_email weak_password password_too_long invalid_credentials email_not_verified email_taken signup_closed access_denied rate_limited forbidden_origin not_signed_in reauth_required invalid_token link_expired oauth_failed oauth_denied oauth_email_unverified account_linked_elsewhere last_sign_in_method method_disabled invalid_code two_factor_not_enabled two_factor_already_enabled challenge_expired not_found forbidden already_member invite_email_mismatch owner_cannot_leave transfer_ownership_first email_unavailable main_email`

English defaults: `import { messages } from "@soroi/auth/errors"; messages.en[code]`. A thrown `AuthException` that crosses a server function boundary arrives as a plain `Error` whose `message` is the code. For full coverage type the app's map as `Record<AuthError, string>`.

## Patterns (TanStack Start example)

```ts
export const signIn = createServerFn({ method: "POST" })
  .validator((d: { email: string; password: string; next?: string }) => d)
  .handler(({ data }) => auth.password.signIn(data));

export const currentUser = createServerFn().handler(() => auth.user());

// route guard
beforeLoad: async ({ location }) => {
  const user = await currentUser();
  if (!user) throw redirect({ to: "/login", search: { next: location.href } });
  return { user };
},
```

App tables reference `auth.users(id)` / `auth.workspaces(id)` (uuid) with `on delete cascade`.

Tests: `import { signInAs } from "@soroi/auth/testing"; const { request } = await signInAs(auth, "a@b.dev");`
