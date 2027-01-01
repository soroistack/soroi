import { deriveKey, randomToken, sha256 } from "./crypto.js";
import { type Db, quoteSchema, resolveDb } from "./db.js";
import { consoleEmail, defaultTemplates, isConsoleEmail } from "./email.js";
import { AuthConfigError, AuthException } from "./errors.js";
import { migrate } from "./migrations.js";
import type {
  AuthConfig,
  CookieOptions,
  EmailContent,
  OAuthMethod,
  OAuthProviderId,
  Pages,
  PasswordMethod,
  SecurityEvent,
  Session,
  Templates,
  User,
} from "./types.js";

export type SessionWithUser = { user: User; session: Session; tokenScopes?: string[]; reauthAt?: Date };

export type RequestContext = {
  request: Request;
  url: URL;
  ip: string | null;
  userAgent: string | null;
  cookie(name: string): string | undefined;
  /** Resolves to false when the framework could not set the cookie here. */
  setCookie(name: string, value: string, maxAge: number): Promise<boolean>;
  clearCookie(name: string): void;
  /** Waits for cookie writes that the framework does asynchronously (Next.js). */
  flush(): Promise<void>;
  cache: { session?: Promise<SessionWithUser | null> };
};

export type Core = {
  config: AuthConfig;
  db: Db;
  s: string;
  url: URL;
  origin: string;
  appName: string;
  basePath: string;
  pages: Pages;
  secure: boolean;
  sessionDays: number;
  rateLimit: boolean;
  /** False when no e-mail can go out. The flows that need one are off then. */
  emailEnabled: boolean;
  password: PasswordMethod | undefined;
  oauth: Map<OAuthProviderId, OAuthMethod>;
  keys: { state: Buffer; totp: Buffer; recovery: Buffer; browser: Buffer };
  cookies: { session: string; oauth: string; challenge: string; pending: string; known: string };
  cookieDomain: string | undefined;
  trustedOrigins: Set<string>;
  roles: readonly string[];
  /** Lowest role that may invite, rename and manage members. */
  manageRole: string;
  tokenPrefix: string;
  twoFactorIssuer: string;
  twoFactorRequired: boolean;
  modules: { twoFactor: boolean; workspaces: boolean; tokens: boolean };
  /** Set by the tokens module: resolves `Authorization: Bearer` API tokens. */
  bearer?: (core: Core, ctx: RequestContext) => Promise<SessionWithUser | null>;
  sendEmail<K extends keyof Templates>(template: K, to: string, data: Parameters<Templates[K]>[0]): Promise<void>;
  /** Runs work after the response, so its duration does not show in response times. Errors are logged. */
  background(work: () => Promise<unknown>): void;
  /** Resolves when all background work has finished. Used by tests and graceful shutdown. */
  settled(): Promise<void>;
  ready(): Promise<void>;
};

const production = () => process.env.NODE_ENV === "production";

export function createCore(config: AuthConfig): Core {
  if (!config.secret || config.secret.length < 32) {
    throw new AuthConfigError("`secret` must be at least 32 characters. Generate one with `openssl rand -base64 32`.");
  }
  let url: URL;
  try {
    url = new URL(config.url);
  } catch {
    throw new AuthConfigError(`\`url\` "${config.url}" is not a valid URL.`);
  }
  const s = quoteSchema(config.schema ?? "auth");
  const basePath = (config.basePath ?? "/auth").replace(/\/+$/, "");
  const secure = url.protocol === "https:";
  const signIn = config.pages?.signIn ?? "/login";
  const afterSignIn = config.pages?.afterSignIn ?? "/";
  const pages: Pages = {
    signIn,
    afterSignIn,
    afterSignOut: config.pages?.afterSignOut ?? "/",
    error: config.pages?.error ?? signIn,
    verified: config.pages?.verified ?? afterSignIn,
    resetPassword: config.pages?.resetPassword ?? "/reset-password",
    twoFactor: config.pages?.twoFactor ?? "/login/two-factor",
    twoFactorSetup: config.pages?.twoFactorSetup ?? "/login/two-factor-setup",
    acceptInvite: config.pages?.acceptInvite ?? "/invite",
  };
  const password = config.methods.find((m): m is PasswordMethod => m.kind === "password");
  const oauth = new Map<OAuthProviderId, OAuthMethod>();
  for (const method of config.methods) {
    if (method.kind === "oauth" && method.clientId && method.clientSecret) oauth.set(method.id, method);
  }
  const cookieDomain = config.cookie?.domain?.replace(/^\./, "") || undefined;
  if (cookieDomain && url.hostname !== cookieDomain && !url.hostname.endsWith(`.${cookieDomain}`)) {
    throw new AuthConfigError(`\`cookie.domain\` "${cookieDomain}" does not contain the host of \`url\` (${url.hostname}).`);
  }
  // `__Host-` cookies are bound to this exact host and cannot be set by subdomains.
  // A shared cookie needs a Domain attribute, which `__Host-` forbids, so it uses `__Secure-`.
  const prefix = secure ? (cookieDomain ? "__Secure-" : "__Host-") : "";
  const name = config.cookie?.name ?? "auth";
  const appName = config.appName ?? url.hostname;
  const roles = config.workspaces?.roles ?? ["owner", "admin", "member"];
  const tokenConfig = typeof config.tokens === "object" ? config.tokens : {};
  const twoFactorConfig = typeof config.twoFactor === "object" ? config.twoFactor : {};

  const email = config.email || undefined;
  if (email && production() && isConsoleEmail(email.send)) {
    throw new AuthConfigError("`consoleEmail()` prints sign-in links to the log, so it does not work in production. Use `resend()` or `email: false`.");
  }
  const templates: Templates = { ...defaultTemplates, ...email?.templates };
  const send = email?.send ?? (production() || config.email === false ? undefined : consoleEmail());

  const rawDb = resolveDb(config.db);
  let migrated: Promise<void> | null = config.migrate === "manual" ? Promise.resolve() : null;
  const ready = () => (migrated ??= migrate(rawDb, s).then(() => undefined));
  const db: Db = {
    query: async (text, params) => {
      await ready();
      return rawDb.query(text, params);
    },
    transaction: async (fn) => {
      await ready();
      return rawDb.transaction(fn);
    },
  };

  const pending = new Set<Promise<unknown>>();

  return {
    config,
    db,
    s,
    url,
    origin: url.origin,
    appName,
    basePath,
    pages,
    secure,
    // Browsers cap cookie lifetimes at 400 days.
    sessionDays: Math.min(config.session?.days ?? 365, 400),
    rateLimit: config.rateLimit ?? true,
    emailEnabled: !!send,
    password,
    oauth,
    keys: {
      state: deriveKey(config.secret, "oauth-state"),
      totp: deriveKey(config.secret, "totp"),
      recovery: deriveKey(config.secret, "recovery-codes"),
      browser: deriveKey(config.secret, "pending-browser"),
    },
    cookies: {
      session: `${prefix}${name}_session`,
      oauth: `${prefix}${name}_oauth`,
      challenge: `${prefix}${name}_challenge`,
      pending: `${prefix}${name}_pending`,
      known: `${prefix}${name}_known`,
    },
    cookieDomain,
    trustedOrigins: new Set([url.origin, ...(config.trustedOrigins ?? []).map((o) => new URL(o).origin)]),
    roles,
    manageRole: config.workspaces?.manage ?? (roles.length > 2 ? roles[1]! : roles[0]!),
    tokenPrefix: tokenConfig.prefix ?? "sk",
    twoFactorIssuer: twoFactorConfig.issuer ?? appName,
    twoFactorRequired: twoFactorConfig.required ?? false,
    modules: { twoFactor: !!config.twoFactor, workspaces: !!config.workspaces, tokens: !!config.tokens },
    ready,
    async sendEmail(template, to, data) {
      if (!send) return;
      const content = (templates[template] as (d: typeof data) => EmailContent)(data);
      await send({ from: email?.from ?? `${appName} <no-reply@${url.hostname}>`, to, ...content });
    },
    background(work) {
      const promise = Promise.resolve()
        .then(work)
        .catch((error) => console.error("[@soroi/auth] background task failed:", error))
        .finally(() => pending.delete(promise));
      pending.add(promise);
    },
    async settled() {
      while (pending.size) await Promise.all([...pending]);
    },
  };
}

export function cookieOptions(core: Core, maxAge: number): CookieOptions {
  return { httpOnly: true, secure: core.secure, sameSite: "lax", path: "/", maxAge, domain: core.cookieDomain };
}

export function serializeCookie(name: string, value: string, options: CookieOptions): string {
  return [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path}`,
    options.domain ? `Domain=${options.domain}` : "",
    `Max-Age=${options.maxAge}`,
    options.httpOnly ? "HttpOnly" : "",
    options.secure ? "Secure" : "",
    `SameSite=${options.sameSite === "strict" ? "Strict" : "Lax"}`,
  ]
    .filter(Boolean)
    .join("; ");
}

function parseCookies(header: string | null): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index < 1) continue;
    const key = part.slice(0, index).trim();
    if (map.has(key)) continue;
    try {
      map.set(key, decodeURIComponent(part.slice(index + 1).trim()));
    } catch {
      // A malformed cookie is ignored like a missing one.
    }
  }
  return map;
}

function forwardedIp(request: Request): string | null {
  // The last entry is the one the nearest proxy added. Earlier entries come from the client and can be forged.
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",").at(-1)!.trim() || null;
  return request.headers.get("x-real-ip");
}

let warnedNoIp = false;

export function createContext(
  core: Core,
  request: Request,
  sink: (name: string, value: string, options: CookieOptions) => void | boolean | Promise<void | boolean>,
  socketIp?: () => string | null,
): RequestContext {
  const jar = parseCookies(request.headers.get("cookie"));
  const writes: Promise<unknown>[] = [];
  const write = (result: void | boolean | Promise<void | boolean>): Promise<boolean> => {
    const done = Promise.resolve(result).then((value) => value !== false);
    writes.push(done);
    return done;
  };
  const ip = core.config.ip ? core.config.ip(request) : (forwardedIp(request) ?? socketIp?.() ?? null);
  if (!ip && !warnedNoIp && production()) {
    warnedNoIp = true;
    console.warn("[@soroi/auth] no client IP on a request, so per-IP rate limits are off. Set `ip` in the config.");
  }
  return {
    request,
    url: new URL(request.url),
    ip,
    userAgent: request.headers.get("user-agent"),
    cookie: (name) => jar.get(name) || undefined,
    setCookie(name, value, maxAge) {
      jar.set(name, value);
      return write(sink(name, value, cookieOptions(core, maxAge)));
    },
    clearCookie(name) {
      jar.delete(name);
      void write(sink(name, "", cookieOptions(core, 0)));
    },
    async flush() {
      while (writes.length) await Promise.all(writes.splice(0));
    },
    cache: {},
  };
}

/**
 * Blocks state-changing calls from other sites, and state-changing calls over GET:
 * SameSite=Lax cookies still go with cross-site GET links. Requests without an Origin header (server to server) pass.
 */
export function assertSameOrigin(core: Core, ctx: RequestContext): void {
  const method = ctx.request.method.toUpperCase();
  if (method === "GET" || method === "HEAD") throw new AuthException("forbidden_origin");
  if (ctx.request.headers.get("sec-fetch-site") === "cross-site") throw new AuthException("forbidden_origin");
  const origin = ctx.request.headers.get("origin");
  if (origin === "null" || (origin && !core.trustedOrigins.has(origin))) throw new AuthException("forbidden_origin");
}

/** Fixed-window counter. Returns false when the key is over its limit. */
export async function hit(core: Core, key: string, limit: number, windowSeconds: number): Promise<boolean> {
  if (!core.rateLimit) return true;
  const [row] = await core.db.query<{ count: number }>(
    `insert into ${core.s}.rate_limits as r (key, window_start, count) values ($1, now(), 1)
     on conflict (key) do update set
       count = case when r.window_start < now() - make_interval(secs => $2::int) then 1 else r.count + 1 end,
       window_start = case when r.window_start < now() - make_interval(secs => $2::int) then now() else r.window_start end
     returning count`,
    [sha256(key), windowSeconds],
  );
  if (Math.random() < 0.01) {
    await core.db.query(`delete from ${core.s}.rate_limits where window_start < now() - interval '1 day'`);
  }
  return Number(row?.count ?? 0) <= limit;
}

/** True when the key already reached its limit. Does not count. */
export async function over(core: Core, key: string, limit: number, windowSeconds: number): Promise<boolean> {
  if (!core.rateLimit) return false;
  const [row] = await core.db.query<{ count: number }>(
    `select count from ${core.s}.rate_limits where key = $1 and window_start >= now() - make_interval(secs => $2::int)`,
    [sha256(key), windowSeconds],
  );
  return Number(row?.count ?? 0) >= limit;
}

export async function limit(core: Core, key: string, max: number, windowSeconds: number): Promise<void> {
  if (!(await hit(core, key, max, windowSeconds))) throw new AuthException("rate_limited");
}

/** Per-IP limit. Skipped when the IP is unknown, so one shared "null" bucket cannot lock out every user. */
export async function limitIp(core: Core, ctx: RequestContext, key: string, max: number, windowSeconds: number): Promise<void> {
  if (ctx.ip) await limit(core, `${key}:ip:${ctx.ip}`, max, windowSeconds);
}

/** For flows that only work through a link in an e-mail. */
export function requireEmail(core: Core): void {
  if (!core.emailEnabled) throw new AuthException("email_unavailable");
}

export async function canSignUp(core: Core, email: string): Promise<boolean> {
  const access = core.config.access ?? "open";
  if (access === "open") return true;
  if (access === "closed") return false;
  return access(email);
}

export async function canSignIn(core: Core, email: string): Promise<boolean> {
  const access = core.config.access ?? "open";
  if (typeof access === "string") return true;
  return access(email);
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const validEmail = (email: string) =>
  email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export type EmailTokenKind = "verify_email" | "reset_password" | "change_email" | "add_email";

export async function issueEmailToken(
  core: Core,
  db: Db,
  kind: EmailTokenKind,
  userId: string,
  email: string,
  ttlSeconds: number,
  options: { replace?: boolean; browser?: string | null } = {},
): Promise<string> {
  const token = randomToken();
  if (options.replace ?? true) {
    await db.query(`delete from ${core.s}.email_tokens where user_id = $1::uuid and kind = $2`, [userId, kind]);
  }
  await db.query(
    `insert into ${core.s}.email_tokens (id, kind, user_id, email, browser, expires_at)
     values ($1, $2, $3::uuid, $4, $5, now() + make_interval(secs => $6::int))`,
    [sha256(token), kind, userId, email, options.browser ?? null, ttlSeconds],
  );
  return token;
}

export type EmailToken = { userId: string; kind: EmailTokenKind; email: string; browser: string | null };

/** Deletes the token as it reads it, so each link works once. */
export async function consumeEmailToken(
  core: Core,
  db: Db,
  kinds: EmailTokenKind[],
  token: string,
): Promise<EmailToken | "invalid_token" | "link_expired"> {
  if (!token || token.length > 200) return "invalid_token";
  const [row] = await db.query<{ user_id: string; kind: EmailTokenKind; email: string; browser: string | null; expired: boolean }>(
    `delete from ${core.s}.email_tokens where id = $1 and kind in (${kinds.map((_, i) => `$${i + 2}`).join(", ")})
     returning user_id::text, kind, email, browser, expires_at < now() as expired`,
    [sha256(token), ...kinds],
  );
  if (!row) return "invalid_token";
  if (row.expired) return "link_expired";
  return { userId: row.user_id, kind: row.kind, email: row.email, browser: row.browser };
}

/** Reads a token without using it up. */
export async function peekEmailToken(core: Core, token: string): Promise<{ userId: string; kind: EmailTokenKind } | null> {
  if (!token || token.length > 200) return null;
  const [row] = await core.db.query<{ user_id: string; kind: EmailTokenKind }>(
    `select user_id::text, kind from ${core.s}.email_tokens where id = $1`,
    [sha256(token)],
  );
  return row ? { userId: row.user_id, kind: row.kind } : null;
}

function relativePath(next: string): string | null {
  // Browsers drop tabs and newlines and read "\" as "/", so "/\t/evil.com" would become "//evil.com".
  if (/[\u0000-\u001f\\]/.test(next)) return null;
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  // TanStack Start's server function endpoint is not a page.
  if (next.startsWith("/_serverFn")) return null;
  return next;
}

export function alertUser(
  core: Core,
  ctx: RequestContext,
  user: { email: string; name: string | null },
  event: SecurityEvent,
): void {
  const { ip, userAgent } = ctx;
  const at = new Date();
  core.background(() =>
    core.sendEmail("securityAlert", user.email, { appName: core.appName, email: user.email, name: user.name, event, ip, userAgent, at }),
  );
}

/** Accepts only paths on this site and URLs on `trustedOrigins`, so `?next=` cannot send users to other domains. */
export function safeNext(core: Core, next: string | null | undefined, fallback: string): string {
  if (!next || next.length > 2000) return fallback;
  const direct = relativePath(next);
  if (direct) return direct;
  try {
    const parsed = new URL(next);
    // "https://app//evil.com/x" has the right origin but the path "//evil.com/x".
    const path = relativePath(`${parsed.pathname}${parsed.search}${parsed.hash}`);
    if (parsed.origin === core.origin) return path ?? fallback;
    // Another app of the same suite, e.g. the login service sending the user back to the app they came from.
    if (path && core.trustedOrigins.has(parsed.origin)) return `${parsed.origin}${path}`;
  } catch {
    // Not a URL.
  }
  return fallback;
}

/**
 * The page the user is on. For a server function call (TanStack Start sends `x-tsr-serverFn`)
 * the request URL is the RPC endpoint, so the page comes from a same-origin Referer instead.
 */
export function pageUrl(core: Core, ctx: RequestContext): string | null {
  // TanStack Start server functions and Next.js server actions both run at a URL that is not the page.
  const isServerFn =
    ctx.request.headers.has("x-tsr-serverfn") || ctx.request.headers.has("next-action") || ctx.url.pathname.startsWith("/_serverFn");
  if (!isServerFn) return safeNext(core, `${ctx.url.pathname}${ctx.url.search}`, "") || null;
  const referer = ctx.request.headers.get("referer");
  return referer ? safeNext(core, referer, "") || null : null;
}

/** The sign-in page link. A sign-in page on another origin (a central login service) gets a full `next` URL back here. */
export function signInLink(core: Core, params: Record<string, string> = {}): string {
  const external = new URL(core.pages.signIn, core.url).origin !== core.origin;
  const next = params.next && external && params.next.startsWith("/") ? `${core.origin}${params.next}` : params.next;
  return link(core, core.pages.signIn, next ? { ...params, next } : params);
}

export function link(core: Core, path: string, params: Record<string, string> = {}): string {
  const target = new URL(path, core.url);
  for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
  return target.toString();
}
