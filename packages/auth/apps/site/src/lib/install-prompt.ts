import { SITE_URL } from "./site";

export type Framework = "tanstack-start" | "nextjs" | "hono" | "other";
export type Driver = "bun" | "pg" | "postgres-js";
export type AccessMode = "open" | "closed" | "allowlist";

export type InstallOptions = {
  framework: Framework;
  driver: Driver;
  methods: { password: boolean; google: boolean; github: boolean };
  access: AccessMode;
  modules: { twoFactor: boolean; workspaces: boolean; tokens: boolean; mcp: boolean };
  extras: { settings: boolean; devLogin: boolean; tests: boolean };
};

export const defaultInstallOptions: InstallOptions = {
  framework: "tanstack-start",
  driver: "bun",
  methods: { password: true, google: true, github: false },
  access: "open",
  modules: { twoFactor: false, workspaces: false, tokens: false, mcp: false },
  extras: { settings: true, devLogin: false, tests: false },
};

export const frameworkLabels: Record<Framework, string> = {
  "tanstack-start": "TanStack Start",
  nextjs: "Next.js (App Router)",
  hono: "Hono",
  other: "Other (any framework with a web Request)",
};

export const driverLabels: Record<Driver, string> = {
  bun: "Bun built-in (DATABASE_URL)",
  pg: "node-postgres (pg)",
  "postgres-js": "postgres.js",
};

export const accessLabels: Record<AccessMode, string> = {
  open: "Anyone can sign up",
  closed: "No sign-up (I create users)",
  allowlist: "Only listed e-mails or domains",
};

const frameworkSetup: Record<Framework, { adapter: string; mount: string; calls: string; guard: string }> = {
  "tanstack-start": {
    adapter: 'Set `framework: tanstackStart()` (import from "@soroi/auth/tanstack").',
    mount:
      'Mount `auth.routes` on a catch-all server route for `/auth/$`: `createFileRoute("/auth/$")({ server: { handlers: auth.routes } })`. On TanStack Start 1.131 use `createServerFileRoute("/auth/$").methods(auth.routes)`.',
    calls:
      'Call the package from server functions. Every server function that changes something uses `createServerFn({ method: "POST" })`. Do not name any file `src/server.ts`; TanStack Start uses that name for its server entry.',
    guard:
      "Protect signed-in routes with `beforeLoad` that calls a server function returning `auth.user()`, and redirects to the login page with `next` when it is null.",
  },
  nextjs: {
    adapter: 'Set `framework: nextjs()` (import from "@soroi/auth/next").',
    mount:
      "Create the route handler `app/auth/[...auth]/route.ts` with `export const GET = auth.handler; export const POST = auth.handler;` (adjust the folder if the app uses `src/app`).",
    calls:
      'Call the package from server actions (`"use server"`) for everything that changes something: sign-in, sign-up, reset, settings. Server components only read: `auth.user()`, `auth.session()`.',
    guard:
      'In server components of signed-in pages, call `await auth.requireUser({ next: "<this page path>" })`. It redirects to the login page when signed out.',
  },
  hono: {
    adapter: "Leave `framework` out. Hono gives a web Request, so use `auth.withRequest(c.req.raw)` per request.",
    mount: 'Mount the auth routes: `app.all("/auth/*", (c) => auth.handler(c.req.raw))`.',
    calls:
      "In each handler: `const api = auth.withRequest(c.req.raw)`, call `api.password.signIn(...)` etc., then copy every `set-cookie` header from `api.headers` onto the response. Use POST routes for everything that changes something.",
    guard:
      "Protect signed-in routes with a middleware that calls `auth.withRequest(c.req.raw).user()` and redirects to the login page with `next` when it is null.",
  },
  other: {
    adapter:
      "Leave `framework` out. Use `auth.withRequest(request)` with the web Request the framework gives (Bun.serve, SvelteKit, React Router, Astro, Elysia, Next.js route handlers all have one).",
    mount: "Send every request under `/auth/*` to `auth.handler(request)` and return its Response.",
    calls:
      "In each server handler: `const api = auth.withRequest(request)`, call the API, then copy every `set-cookie` header from `api.headers` onto the response. Use POST for everything that changes something.",
    guard:
      "Protect signed-in pages on the server: call `auth.withRequest(request).user()` and redirect to the login page with `next` when it is null.",
  },
};

const driverSetup: Record<Driver, string> = {
  bun: "`db: process.env.DATABASE_URL` (this works on the Bun runtime only).",
  pg: "`db: pg(pool)` with the app's `new Pool({ connectionString: process.env.DATABASE_URL })` (import `pg` from @soroi/auth). Install the `pg` driver only if the app does not have it.",
  "postgres-js": "`db: postgresJs(sql)` with the app's `postgres(process.env.DATABASE_URL)` client (import `postgresJs` from @soroi/auth).",
};

const accessSetup: Record<AccessMode, string | null> = {
  open: null,
  closed: '`access: "closed"`. Nobody signs up; create users with `auth.users.create(...)` in a script.',
  allowlist: '`access: allowlist(process.env.ALLOWED_EMAILS)` (comma-separated e-mails, or "@domain.com" for a whole domain). Keep `verifyEmail` on.',
};

/** True when the options can make a working setup: at least one sign-in method. */
export const validInstallOptions = (options: InstallOptions) =>
  options.methods.password || options.methods.google || options.methods.github;

export function buildInstallPrompt(options: InstallOptions): string {
  const fw = frameworkSetup[options.framework];
  const { methods, modules, extras } = options;
  const methodCalls = [
    methods.password ? "`password()`" : null,
    methods.google ? "`google(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET)`" : null,
    methods.github ? "`github(process.env.GITHUB_CLIENT_ID, process.env.GITHUB_CLIENT_SECRET)`" : null,
  ].filter(Boolean);
  const env = [
    "AUTH_SECRET",
    "BASE_URL",
    "DATABASE_URL",
    "RESEND_API_KEY",
    methods.google ? "GOOGLE_CLIENT_ID" : null,
    methods.google ? "GOOGLE_CLIENT_SECRET" : null,
    methods.github ? "GITHUB_CLIENT_ID" : null,
    methods.github ? "GITHUB_CLIENT_SECRET" : null,
    options.access === "allowlist" ? "ALLOWED_EMAILS" : null,
    extras.devLogin ? "DEV_LOGIN" : null,
  ].filter(Boolean);
  const moduleConfig = [
    modules.twoFactor ? "`twoFactor: true`" : null,
    modules.workspaces ? '`workspaces: { roles: ["owner", "admin", "member"] }`' : null,
    modules.tokens ? "`tokens: true`" : null,
  ].filter(Boolean);

  const pages = [
    methods.password ? "login (e-mail and password form, handles `?error=`, `?verified=1` and `?next=`)" : "login (handles `?error=` and `?next=`)",
    methods.password && options.access !== "closed" ? "sign-up (shows \"check your inbox\" when `next` is `verify_email`)" : null,
    methods.password ? "forgot password (`auth.password.requestReset`)" : null,
    methods.password ? "new password at `pages.resetPassword` (`auth.password.reset` with `?token=`)" : null,
    modules.twoFactor ? "two-factor code page at `pages.twoFactor` (`auth.twoFactor.verify`)" : null,
    modules.mcp
      ? "MCP consent page at `consentPage` (`oauth.pending`, then `oauth.approve` or `oauth.deny`): show `redirect.label`, say when `justRegistered`, warn when `redirect.kind` is `web`"
      : null,
    modules.workspaces ? "invite page at `pages.acceptInvite` (`auth.workspaces.inviteInfo`, then `acceptInvite` after sign-in)" : null,
  ].filter(Boolean);

  const settings = [
    extras.settings && methods.password ? "change password (`auth.account.changePassword`)" : null,
    extras.settings ? "active sessions with \"sign out other devices\" (`auth.sessions.list`, `revokeOthers`)" : null,
    extras.settings && (methods.google || methods.github) ? "connected accounts (links to `/auth/<provider>?link=1&next=<settings path>`, `auth.account.unlink`)" : null,
    modules.twoFactor ? "two-factor setup: `setup()` → show the `uri` as a QR code and the `secret` as text → `enable({ code })` → show the recovery codes once; also `disable`" : null,
    modules.workspaces ? "workspace: create, members with roles, invite by e-mail, pending invites" : null,
    modules.mcp ? "connected MCP clients, with a button that removes the app's grant and calls `oauth.revokeConnection({ clientId, userId })`" : null,
    modules.tokens ? "API tokens: create (show the token once), list, revoke" : null,
  ].filter(Boolean);

  const config = [
    "`url: process.env.BASE_URL`, `secret: process.env.AUTH_SECRET`",
    driverSetup[options.driver],
    `\`methods: [${methodCalls.map((m) => m!.replace(/`/g, "")).join(", ")}]\``,
    '`email: { from: "<App> <no-reply@<domain>>", send: resend(process.env.RESEND_API_KEY) }`',
    "`pages` with the real paths of the pages below",
    ...(accessSetup[options.access] ? [accessSetup[options.access]!] : []),
    ...(moduleConfig as string[]),
    ...(extras.devLogin ? ["`devLogin: process.env.DEV_LOGIN` (local only; never in production config)"] : []),
    fw.adapter,
  ];
  const steps = [
    "Install `@soroi/auth`.",
    `Create the auth config in a server-only module that fits this app's layout (for example \`src/auth.ts\` or \`lib/auth.ts\`). Call \`createAuth({ ... })\` with:\n${config.map((c) => `   - ${c}`).join("\n")}`,
    fw.mount,
    fw.calls,
    `Build these pages in this app's own style and language: ${pages.join("; ")}.`,
    fw.guard,
    ...(settings.length ? [`Add a settings page with: ${settings.join("; ")}.`] : []),
    ...(modules.tokens
      ? ["In API routes, read bearer tokens with `auth.withRequest(request).session()`. Answer 401 when it is null, and check `scopes` yourself."]
      : []),
    ...(modules.mcp
      ? [
          "Add MCP sign-in with `createOAuthServer` from `@soroi/auth`, as the MCP sign-in docs show: `url`, `resource` (the app's MCP endpoint), the same `db` as `createAuth`, `consentPage`, `viewer`, `signIn` and `isConnected`. `viewer` returns null for API token sessions.",
          "Mount `oauth.handlers` on `/oauth/register`, `/oauth/authorize`, `/oauth/token`, `/oauth/revoke` and the two `/.well-known/oauth-*` URLs. Store the app's own grant (who connected which client, with what access) in the same transaction as `oauth.approve`.",
          "On the MCP endpoint, read the bearer token with `oauth.verifyAccessToken(bearer)`. Answer 401 with a `WWW-Authenticate` header that names the protected-resource metadata when it is null.",
        ]
      : []),
    ...(extras.tests ? ["Add tests that sign in with `signInAs(auth, email)` from `@soroi/auth/testing`. `await auth.settled()` before reading e-mails."] : []),
    `Add ${env.map((e) => `\`${e}\``).join(", ")} to the env example file.`,
    "Run `bunx --bun soroi-auth doctor` and fix what it reports. Tell me the redirect URIs it prints.",
  ];

  const lines: string[] = [
    "# Add login to this app with @soroi/auth",
    "",
    `Read ${SITE_URL}/llms-full.txt first. It has the whole API. After install, also read node_modules/@soroi/auth/AGENTS.md.`,
    "",
    `Framework: ${frameworkLabels[options.framework]}. Database: PostgreSQL, ${driverLabels[options.driver]}.`,
    "",
    "## Steps",
    "",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    "## Rules",
    "",
    "- Show every `AuthError` a call can return, in the app's own words. Pages import `AuthError` and `messages` from `@soroi/auth/errors`; never import `@soroi/auth` into browser code.",
    "- Handle `reauth_required`: ask for the password and call `auth.account.reauthenticate({ password })`, then retry.",
    "- Use `result.redirectTo` after sign-in and after the two-factor step.",
    "- Do not add a client SDK or any other auth package. Do not write session or cookie code by hand. Do not render pages from the auth package.",
  ];
  return `${lines.join("\n")}\n`;
}
