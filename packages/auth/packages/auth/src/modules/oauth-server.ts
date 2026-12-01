import { randomUUID } from "node:crypto";
import { randomToken, safeEqual, sha256, sha256Base64Url } from "../crypto.js";
import { type Db, type Row, quoteSchema, resolveDb } from "../db.js";
import { AuthConfigError } from "../errors.js";

// An OAuth 2.1 authorization server for MCP clients: dynamic client registration (RFC 7591), the
// authorization code flow with PKCE S256 only, refresh token rotation and revocation (RFC 7009).
// The app owns the consent page and what a connection may do. This module owns clients, codes and tokens.

export const ACCESS_TOKEN_SECONDS = 3600;
export const REFRESH_TOKEN_SECONDS = 30 * 24 * 3600;
const CONSENT_SECONDS = 10 * 60;
const CODE_SECONDS = 5 * 60;
const MAX_REDIRECT_URIS = 10;
const NEW_CLIENT_MS = 60 * 60_000;

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const BLOCKED_SCHEMES = new Set([
  "javascript:",
  "data:",
  "file:",
  "vbscript:",
  "blob:",
  "about:",
  "filesystem:",
  "ws:",
  "wss:",
  "ftp:",
]);

export type OAuthServerError =
  | "invalid_request"
  | "invalid_client"
  | "invalid_grant"
  | "invalid_target"
  | "unsupported_grant_type"
  | "invalid_redirect_uri"
  | "invalid_client_metadata";

type Failure = { ok: false; status: 400 | 401; error: OAuthServerError; description: string };

const failure = (error: OAuthServerError, description: string, status: 400 | 401 = 400): Failure => ({
  ok: false,
  status,
  error,
  description,
});

/**
 * Null when the URI may be a redirect target: https, http on a loopback host, or a private-use
 * scheme of a native app (RFC 8252, e.g. cursor://). The consent page sends the browser there,
 * so a script scheme would run as the signed-in user.
 */
export function redirectUriProblem(value: unknown): string | null {
  if (typeof value !== "string") return "is not a string";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "is not a URL";
  }
  if (value.length > 2000) return "is too long";
  // Some servers store a client's URIs joined by commas, so a comma could hide a second URI.
  if (value.includes(",")) return "has a comma";
  if (url.hash) return "has a fragment";
  if (url.username || url.password) return "has a user name";
  if (url.protocol === "https:") return null;
  if (url.protocol === "http:") return LOOPBACK_HOSTS.has(url.hostname) ? null : "must use https outside localhost";
  if (BLOCKED_SCHEMES.has(url.protocol)) return "uses a blocked scheme";
  return null;
}

/** Exact match. Loopback redirects may use another port (RFC 8252 section 7.3). */
export function redirectUriMatches(registered: string, requested: string): boolean {
  if (registered === requested) return true;
  if (redirectUriProblem(requested)) return false;
  try {
    const a = new URL(registered);
    const b = new URL(requested);
    return (
      a.protocol === "http:" &&
      b.protocol === "http:" &&
      LOOPBACK_HOSTS.has(a.hostname) &&
      a.hostname === b.hostname &&
      a.pathname === b.pathname &&
      a.search === b.search
    );
  } catch {
    return false;
  }
}

export type RedirectTarget = {
  /** `loopback`: a program on the person's own computer. `app`: an installed app's own scheme. `web`: a website. */
  kind: "loopback" | "app" | "web";
  /** The host, or the scheme for `app`. */
  label: string;
};

export function redirectTarget(uri: string): RedirectTarget {
  const url = new URL(uri);
  if (url.protocol === "https:") return { kind: "web", label: url.host };
  if (url.protocol === "http:") return { kind: "loopback", label: url.host };
  return { kind: "app", label: url.protocol };
}

function redirectWith(uri: string, params: Record<string, string | null>): string {
  const url = new URL(uri);
  for (const [key, value] of Object.entries(params)) if (value !== null) url.searchParams.set(key, value);
  return url.toString();
}

/** Fixed-window counters in memory, per process. */
export function createRateLimit(max: number, windowMs: number) {
  const windows = new Map<string, { start: number; count: number }>();
  return (key: string, now = Date.now()): boolean => {
    const current = windows.get(key);
    if (!current || now - current.start >= windowMs) {
      if (windows.size > 10_000) {
        for (const [entry, value] of windows) if (now - value.start >= windowMs) windows.delete(entry);
      }
      windows.set(key, { start: now, count: 1 });
      return true;
    }
    if (current.count >= max) return false;
    current.count += 1;
    return true;
  };
}

/** The SQL of the module's tables, for apps that keep them in their own migrations. `s` is a quoted schema. */
export const oauthServerTables = (s: string): string[] => [
  `create table ${s}.oauth_client (
    client_id text primary key,
    client_secret_hash text,
    name text,
    redirect_uris jsonb not null,
    created_at timestamptz not null default now()
  )`,
  `create table ${s}.oauth_authorization (
    id uuid primary key default gen_random_uuid(),
    client_id text not null references ${s}.oauth_client(client_id) on delete cascade,
    user_id text not null,
    redirect_uri text not null,
    state text,
    code_challenge text not null,
    scope text not null default '',
    resource text,
    code_hash text unique,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
  )`,
  `create index oauth_authorization_user_idx on ${s}.oauth_authorization(user_id)`,
  `create table ${s}.oauth_token (
    id uuid primary key default gen_random_uuid(),
    access_token_hash text not null unique,
    refresh_token_hash text unique,
    client_id text not null references ${s}.oauth_client(client_id) on delete cascade,
    user_id text not null,
    scope text not null default '',
    resource text,
    access_expires_at timestamptz not null,
    refresh_expires_at timestamptz,
    rotated_at timestamptz,
    created_at timestamptz not null default now()
  )`,
  `create index oauth_token_client_user_idx on ${s}.oauth_token(client_id, user_id)`,
];

export type OAuthServerConfig = {
  /** The app's public URL without a trailing slash. It is the issuer. */
  url: string;
  /** The URL that the tokens are for, e.g. `${url}/mcp`. Tokens of another resource do not work here. */
  resource: string;
  name: string;
  /** A database URL (Bun only) or an adapter, e.g. `pg(pool)`. It may be another database than the one of `createAuth`. */
  db: Db | string;
  /** Postgres schema of the tables. Default "auth", where the package's migrations make them. */
  schema?: string;
  /** Paths of the endpoints. Default `/oauth/{authorize,token,register,revoke}`. */
  paths?: Partial<{ authorize: string; token: string; register: string; revoke: string }>;
  /** The app's consent page. It gets `?consent_code=`. */
  consentPage: string;
  scopes?: string[];
  /**
   * The signed-in person, or null. Only a finished browser session counts: refuse API tokens.
   * `@soroi/auth` makes a session only after the second factor, so `auth.session()` is enough.
   */
  viewer(request: Request): Promise<{ id: string } | null>;
  /** The sign-in page link that comes back to `back`. */
  signIn(back: string): string;
  /** False when the person removed the connection. Checked before every token is issued. */
  isConnected(db: Db, connection: { userId: string; clientId: string }): Promise<boolean>;
  /** The client IP for rate limits. Default: the last `x-forwarded-for` entry, then `x-real-ip`. */
  ip?: (request: Request) => string | null;
  /** Default true. Counters live in memory, per process. */
  rateLimit?: boolean;
  headers?: Record<string, string>;
  now?: () => Date;
};

export type PendingConsent = {
  id: string;
  clientId: string;
  clientName: string | null;
  expired: boolean;
  redirect: RedirectTarget;
  /** The client registered less than an hour ago. Nobody verified its name. */
  justRegistered: boolean;
};

type Client = { clientId: string; secretHash: string | null; name: string | null; redirectUris: string[]; createdAt: Date };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;
const CHALLENGE = /^[A-Za-z0-9\-_]{43}$/;
const AUTH_METHODS = ["none", "client_secret_post", "client_secret_basic"];

const date = (value: unknown) => new Date(value as string);
const strings = (value: unknown): string[] => {
  const list: unknown = typeof value === "string" ? JSON.parse(value) : value;
  return Array.isArray(list) ? list.filter((item) => typeof item === "string") : [];
};

function credentialsOf(headers: Headers, body: URLSearchParams) {
  // client_secret_basic form-encodes both parts (RFC 6749 section 2.3.1).
  const basic = /^Basic\s+(\S+)$/i.exec(headers.get("authorization") ?? "")?.[1];
  const decoded = basic ? Buffer.from(basic, "base64").toString("utf8") : "";
  const split = decoded.indexOf(":");
  if (split > 0) {
    const decode = (value: string) => {
      try {
        return decodeURIComponent(value.replace(/\+/g, " "));
      } catch {
        return value;
      }
    };
    return { clientId: decode(decoded.slice(0, split)), secret: decode(decoded.slice(split + 1)) };
  }
  return { clientId: body.get("client_id"), secret: body.get("client_secret") };
}

async function formBody(request: Request): Promise<URLSearchParams> {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return new URLSearchParams(await request.text());
  }
  const value: unknown = await request.json().catch(() => null);
  const params = new URLSearchParams();
  for (const [key, item] of Object.entries(value && typeof value === "object" ? value : {})) {
    if (typeof item === "string") params.set(key, item);
  }
  return params;
}

const trimSlash = (value: string) => value.replace(/\/+$/, "");

export function createOAuthServer(config: OAuthServerConfig) {
  if (trimSlash(config.url) !== config.url) throw new AuthConfigError("`url` of the OAuth server cannot end with a slash.");
  const s = quoteSchema(config.schema ?? "auth");
  const main = resolveDb(config.db);
  const now = config.now ?? (() => new Date());
  const paths = {
    authorize: "/oauth/authorize",
    token: "/oauth/token",
    register: "/oauth/register",
    revoke: "/oauth/revoke",
    ...config.paths,
  };
  const scopes = config.scopes ?? ["offline_access"];
  const later = (seconds: number, at = now()) => new Date(at.getTime() + seconds * 1000).toISOString();
  const limited = config.rateLimit ?? true;
  const takeRegistration = createRateLimit(20, 3_600_000);
  const takeTokenCall = createRateLimit(120, 60_000);

  function clientIp(request: Request): string {
    const own = config.ip?.(request);
    if (own !== undefined) return own ?? "unknown";
    // The nearest proxy adds the last entry. A client can forge the ones before it.
    const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
    return forwarded || request.headers.get("x-real-ip") || "unknown";
  }

  // ---- clients

  async function getClient(clientId: string | null, db: Db = main): Promise<Client | null> {
    if (!clientId || clientId.length > 200) return null;
    const [row] = await db.query(
      `select client_id, client_secret_hash, name, redirect_uris, created_at from ${s}.oauth_client where client_id = $1`,
      [clientId],
    );
    if (!row) return null;
    return {
      clientId: String(row.client_id),
      secretHash: (row.client_secret_hash as string | null) ?? null,
      name: (row.name as string | null) ?? null,
      redirectUris: strings(row.redirect_uris),
      createdAt: date(row.created_at),
    };
  }

  async function registerClient(body: unknown) {
    const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    const uris = input.redirect_uris;
    if (!Array.isArray(uris) || uris.length === 0 || uris.length > MAX_REDIRECT_URIS) {
      return failure("invalid_client_metadata", "Send 1 to 10 redirect URIs.");
    }
    for (const uri of uris) {
      const problem = redirectUriProblem(uri);
      if (problem) return failure("invalid_redirect_uri", `The redirect URI ${problem}.`);
    }
    const rawName = input.client_name;
    if (rawName !== undefined && (typeof rawName !== "string" || rawName.trim().length > 100)) {
      return failure("invalid_client_metadata", "The client name is too long.");
    }
    const method = input.token_endpoint_auth_method ?? "none";
    if (typeof method !== "string" || !AUTH_METHODS.includes(method)) {
      return failure("invalid_client_metadata", "The token endpoint auth method is not supported.");
    }
    const list = (value: unknown, fallback: string[]) =>
      value === undefined ? fallback : Array.isArray(value) && value.every((item) => typeof item === "string") ? (value as string[]) : null;
    const grants = list(input.grant_types, ["authorization_code"]);
    const responses = list(input.response_types, ["code"]);
    if (
      !grants?.every((grant) => grant === "authorization_code" || grant === "refresh_token") ||
      !responses?.every((type) => type === "code")
    ) {
      return failure("invalid_client_metadata", "Only the authorization code flow with refresh tokens is supported.");
    }
    const clientId = randomUUID();
    const secret = method === "none" ? null : randomToken();
    const createdAt = now();
    const name = typeof rawName === "string" ? rawName.trim() || null : null;
    await main.query(
      `insert into ${s}.oauth_client (client_id, client_secret_hash, name, redirect_uris, created_at)
       values ($1, $2, $3, $4::text::jsonb, $5::timestamptz)`,
      [clientId, secret ? sha256(secret) : null, name, JSON.stringify(uris), createdAt.toISOString()],
    );
    return {
      ok: true as const,
      client: {
        client_id: clientId,
        client_id_issued_at: Math.floor(createdAt.getTime() / 1000),
        ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
        ...(name ? { client_name: name } : {}),
        redirect_uris: uris as string[],
        token_endpoint_auth_method: method,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
    };
  }

  async function authenticateClient(headers: Headers, body: URLSearchParams): Promise<Client | null> {
    const { clientId, secret } = credentialsOf(headers, body);
    const client = await getClient(clientId);
    if (!client) return null;
    if (client.secretHash && (!secret || !safeEqual(sha256(secret), client.secretHash))) return null;
    return client;
  }

  // ---- authorize and consent

  function resourceOf(value: string | null): string | null {
    if (value === null) return config.resource;
    const asked = trimSlash(value);
    return asked === trimSlash(config.resource) || asked === config.url ? config.resource : null;
  }

  type AuthorizeCheck =
    | {
        ok: true;
        request: { clientId: string; redirectUri: string; state: string | null; codeChallenge: string; scope: string };
      }
    // The client or redirect URI is unknown: show an error, never redirect.
    | { ok: false; kind: "page"; message: string }
    // The redirect URI is known: send the error back to the client.
    | { ok: false; kind: "redirect"; location: string };

  async function checkAuthorize(params: URLSearchParams): Promise<AuthorizeCheck> {
    const client = await getClient(params.get("client_id"));
    if (!client) return { ok: false, kind: "page", message: "This agent is not registered. Connect it again." };
    const requested = params.get("redirect_uri") ?? (client.redirectUris.length === 1 ? client.redirectUris[0]! : null);
    // The check also covers clients that were stored before the rules of redirectUriProblem.
    if (!requested || redirectUriProblem(requested) || !client.redirectUris.some((uri) => redirectUriMatches(uri, requested))) {
      return { ok: false, kind: "page", message: "The agent asked to return to an address it did not register." };
    }
    const state = params.get("state");
    const refuse = (error: string, description: string): AuthorizeCheck => ({
      ok: false,
      kind: "redirect",
      location: redirectWith(requested, { error, error_description: description, state }),
    });
    if (params.get("response_type") !== "code") return refuse("unsupported_response_type", "Only response_type=code is supported.");
    const codeChallenge = params.get("code_challenge") ?? "";
    if (params.get("code_challenge_method") !== "S256" || !CHALLENGE.test(codeChallenge)) {
      return refuse("invalid_request", "PKCE with S256 is required.");
    }
    if (!resourceOf(params.get("resource"))) return refuse("invalid_target", "This server has no such resource.");
    return {
      ok: true,
      request: { clientId: client.clientId, redirectUri: requested, state, codeChallenge, scope: (params.get("scope") ?? "").slice(0, 500) },
    };
  }

  async function createAuthorization(request: Extract<AuthorizeCheck, { ok: true }>["request"], userId: string): Promise<string> {
    const at = now();
    await main.query(`delete from ${s}.oauth_authorization where expires_at < $1::timestamptz`, [later(-86_400, at)]);
    const [row] = await main.query<{ id: string }>(
      `insert into ${s}.oauth_authorization (client_id, user_id, redirect_uri, state, code_challenge, scope, resource, expires_at, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9::timestamptz) returning id::text as id`,
      [
        request.clientId,
        userId,
        request.redirectUri,
        request.state,
        request.codeChallenge,
        request.scope,
        config.resource,
        later(CONSENT_SECONDS, at),
        at.toISOString(),
      ],
    );
    return row!.id;
  }

  /** A consent of this person that nobody answered yet, or null. */
  async function pending(input: { consentCode: string; userId: string }, db: Db = main): Promise<PendingConsent | null> {
    if (!UUID.test(input.consentCode)) return null;
    const [row] = await db.query(
      `select a.id::text as id, a.client_id, a.redirect_uri, a.expires_at, c.name, c.created_at as client_created_at
       from ${s}.oauth_authorization a join ${s}.oauth_client c on c.client_id = a.client_id
       where a.id = $1::uuid and a.user_id = $2 and a.code_hash is null`,
      [input.consentCode, input.userId],
    );
    if (!row || redirectUriProblem(row.redirect_uri)) return null;
    return {
      id: String(row.id),
      clientId: String(row.client_id),
      clientName: (row.name as string | null) ?? null,
      expired: date(row.expires_at) <= now(),
      redirect: redirectTarget(String(row.redirect_uri)),
      justRegistered: now().getTime() - date(row.client_created_at).getTime() < NEW_CLIENT_MS,
    };
  }

  /**
   * Turns the consent into a one-time code. Returns where the browser goes next, or null when the consent is
   * gone, expired or answered. Pass the transaction that stores the app's own grant.
   */
  async function approve(input: { consentCode: string; userId: string }, db: Db = main): Promise<string | null> {
    if (!(await pending(input, db))) return null;
    const code = randomToken();
    const [row] = await db.query<{ redirect_uri: string; state: string | null }>(
      `update ${s}.oauth_authorization set code_hash = $3, expires_at = $4::timestamptz
       where id = $1::uuid and user_id = $2 and code_hash is null and expires_at > $5::timestamptz
       returning redirect_uri, state`,
      [input.consentCode, input.userId, sha256(code), later(CODE_SECONDS), now().toISOString()],
    );
    return row ? redirectWith(row.redirect_uri, { code, state: row.state }) : null;
  }

  /** Deletes the consent. Returns the client's redirect with `access_denied`, or null when there is no such consent. */
  async function deny(input: { consentCode: string; userId: string }, db: Db = main): Promise<string | null> {
    if (!(await pending(input, db))) return null;
    const [row] = await db.query<{ redirect_uri: string; state: string | null }>(
      `delete from ${s}.oauth_authorization where id = $1::uuid and user_id = $2 and code_hash is null returning redirect_uri, state`,
      [input.consentCode, input.userId],
    );
    return row ? redirectWith(row.redirect_uri, { error: "access_denied", state: row.state }) : null;
  }

  // ---- tokens

  async function issueTokens(tx: Db, owner: { clientId: string; userId: string; scope: string; resource: string | null }) {
    const at = now();
    const accessToken = randomToken();
    const refreshToken = randomToken();
    await tx.query(
      `insert into ${s}.oauth_token (access_token_hash, refresh_token_hash, client_id, user_id, scope, resource,
         access_expires_at, refresh_expires_at, created_at)
       values ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8::timestamptz, $9::timestamptz)`,
      [
        sha256(accessToken),
        sha256(refreshToken),
        owner.clientId,
        owner.userId,
        owner.scope,
        owner.resource,
        later(ACCESS_TOKEN_SECONDS, at),
        later(REFRESH_TOKEN_SECONDS, at),
        at.toISOString(),
      ],
    );
    // A rotated row only matters for reuse detection while its refresh token could still be valid.
    await tx.query(
      `delete from ${s}.oauth_token where client_id = $1 and user_id = $2
         and coalesce(refresh_expires_at, access_expires_at) < $3::timestamptz`,
      [owner.clientId, owner.userId, at.toISOString()],
    );
    return {
      access_token: accessToken,
      token_type: "Bearer" as const,
      expires_in: ACCESS_TOKEN_SECONDS,
      refresh_token: refreshToken,
      scope: owner.scope,
    };
  }

  /** Deletes the tokens and open consents of one connection. */
  async function revokeConnection(input: { clientId: string; userId: string }, db: Db = main): Promise<void> {
    await db.query(`delete from ${s}.oauth_token where client_id = $1 and user_id = $2`, [input.clientId, input.userId]);
    await db.query(`delete from ${s}.oauth_authorization where client_id = $1 and user_id = $2`, [input.clientId, input.userId]);
  }

  type Exchange = Failure | { ok: true; tokens: Awaited<ReturnType<typeof issueTokens>> };

  async function exchangeCode(clientId: string, body: URLSearchParams): Promise<Exchange> {
    const code = body.get("code");
    const verifier = body.get("code_verifier") ?? "";
    if (!code || !VERIFIER.test(verifier)) return failure("invalid_request", "code and a valid code_verifier are needed.");
    if (!resourceOf(body.get("resource"))) return failure("invalid_target", "This server has no such resource.");
    return main.transaction<Exchange>(async (tx) => {
      // Deleting the row makes the code single-use, even for two requests at once.
      const [row] = await tx.query(
        `delete from ${s}.oauth_authorization where code_hash = $1
         returning client_id, user_id, redirect_uri, code_challenge, scope, resource, expires_at`,
        [sha256(code)],
      );
      if (!row || row.client_id !== clientId || date(row.expires_at) <= now() || row.resource !== config.resource) {
        return failure("invalid_grant", "The code is not valid.");
      }
      const redirectUri = body.get("redirect_uri");
      if (redirectUri !== null && redirectUri !== row.redirect_uri) return failure("invalid_grant", "redirect_uri does not match.");
      if (!safeEqual(sha256Base64Url(verifier), String(row.code_challenge))) {
        return failure("invalid_grant", "code_verifier does not match.");
      }
      const owner = { clientId, userId: String(row.user_id), scope: String(row.scope), resource: config.resource };
      if (!(await config.isConnected(tx, owner))) return failure("invalid_grant", "The connection was removed.");
      return { ok: true, tokens: await issueTokens(tx, owner) };
    });
  }

  const ownTokens = `(resource is null or resource = $2)`;

  async function refresh(clientId: string, body: URLSearchParams): Promise<Exchange> {
    const token = body.get("refresh_token");
    if (!token) return failure("invalid_request", "refresh_token is needed.");
    if (!resourceOf(body.get("resource"))) return failure("invalid_target", "This server has no such resource.");
    const [row] = await main.query(
      `select id::text as id, client_id, user_id, scope, resource, refresh_expires_at, rotated_at
       from ${s}.oauth_token where refresh_token_hash = $1 and ${ownTokens}`,
      [sha256(token), config.resource],
    );
    if (!row || row.client_id !== clientId) return failure("invalid_grant", "The refresh token is not valid.");
    const owner = { clientId, userId: String(row.user_id), scope: String(row.scope), resource: config.resource };
    if (row.rotated_at) {
      // A used refresh token came back: someone may have copied it. End the whole connection's tokens.
      await revokeConnection(owner);
      return failure("invalid_grant", "The refresh token was already used.");
    }
    if (!row.refresh_expires_at || date(row.refresh_expires_at) <= now()) return failure("invalid_grant", "The refresh token expired.");
    if (!(await config.isConnected(main, owner))) return failure("invalid_grant", "The connection was removed.");
    return main.transaction<Exchange>(async (tx) => {
      const rotated: Row[] = await tx.query(
        `update ${s}.oauth_token set rotated_at = $2::timestamptz where id = $1::uuid and rotated_at is null returning 1 as done`,
        [row.id, now().toISOString()],
      );
      if (!rotated.length) return failure("invalid_grant", "The refresh token was already used.");
      return { ok: true, tokens: await issueTokens(tx, owner) };
    });
  }

  async function exchange(headers: Headers, body: URLSearchParams): Promise<Exchange> {
    const client = await authenticateClient(headers, body);
    if (!client) return failure("invalid_client", "Unknown client.", 401);
    const grant = body.get("grant_type");
    if (grant === "authorization_code") return exchangeCode(client.clientId, body);
    if (grant === "refresh_token") return refresh(client.clientId, body);
    return failure("unsupported_grant_type", "Use authorization_code or refresh_token.");
  }

  /** The client and user of a live access token for this resource, or null. */
  async function verifyAccessToken(token: string): Promise<{ clientId: string; userId: string; scope: string } | null> {
    if (!token || token.length > 200) return null;
    const [row] = await main.query(
      `select client_id, user_id, scope from ${s}.oauth_token
       where access_token_hash = $1 and ${ownTokens} and access_expires_at > $3::timestamptz`,
      [sha256(token), config.resource, now().toISOString()],
    );
    return row ? { clientId: String(row.client_id), userId: String(row.user_id), scope: String(row.scope) } : null;
  }

  // ---- HTTP

  const headersOf = (cache = "no-store") => ({ ...config.headers, "cache-control": cache });
  const json = (body: unknown, status = 200, cache?: string) => Response.json(body, { status, headers: headersOf(cache) });
  const errorResponse = (result: Failure) => json({ error: result.error, error_description: result.description }, result.status);
  const tooMany = () => json({ error: "rate_limited", error_description: "Try again later." }, 429);
  const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

  const handlers = {
    async register(request: Request): Promise<Response> {
      if (limited && !takeRegistration(clientIp(request))) return tooMany();
      const result = await registerClient(await request.json().catch(() => null));
      return result.ok ? json(result.client, 201) : errorResponse(result);
    },
    /** Checks the client first, then the sign-in. A signed-in person always lands on the consent page. */
    async authorize(request: Request): Promise<Response> {
      const url = new URL(request.url);
      const check = await checkAuthorize(url.searchParams);
      if (!check.ok && check.kind === "redirect") return redirect(check.location);
      if (!check.ok) {
        return new Response(`${config.name} could not connect the agent. ${check.message}`, {
          status: 400,
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
        });
      }
      const viewer = await config.viewer(request);
      if (!viewer) return redirect(config.signIn(`${config.url}${paths.authorize}${url.search}`));
      const consentCode = await createAuthorization(check.request, viewer.id);
      const separator = config.consentPage.includes("?") ? "&" : "?";
      return redirect(`${config.consentPage}${separator}consent_code=${encodeURIComponent(consentCode)}`);
    },
    async token(request: Request): Promise<Response> {
      if (limited && !takeTokenCall(clientIp(request))) return tooMany();
      const result = await exchange(request.headers, await formBody(request));
      return result.ok ? json(result.tokens) : errorResponse(result);
    },
    /** Answers ok for unknown tokens too, so callers learn nothing. */
    async revoke(request: Request): Promise<Response> {
      if (limited && !takeTokenCall(clientIp(request))) return tooMany();
      const body = await formBody(request);
      const client = await authenticateClient(request.headers, body);
      if (!client) return errorResponse(failure("invalid_client", "Unknown client.", 401));
      const token = body.get("token");
      if (token) {
        await main.query(
          `delete from ${s}.oauth_token where client_id = $1 and (access_token_hash = $2 or refresh_token_hash = $2)`,
          [client.clientId, sha256(token)],
        );
      }
      return new Response(null, { status: 200, headers: headersOf() });
    },
    preflight: (): Response => new Response(null, { status: 204, headers: config.headers }),
    /** RFC 8414, for `/.well-known/oauth-authorization-server`. */
    serverMetadata: (): Response =>
      json(
        {
          issuer: config.url,
          authorization_endpoint: `${config.url}${paths.authorize}`,
          token_endpoint: `${config.url}${paths.token}`,
          registration_endpoint: `${config.url}${paths.register}`,
          revocation_endpoint: `${config.url}${paths.revoke}`,
          response_types_supported: ["code"],
          grant_types_supported: ["authorization_code", "refresh_token"],
          code_challenge_methods_supported: ["S256"],
          token_endpoint_auth_methods_supported: AUTH_METHODS,
          revocation_endpoint_auth_methods_supported: AUTH_METHODS,
          scopes_supported: scopes,
        },
        200,
        "max-age=3600",
      ),
    /** RFC 9728, for `/.well-known/oauth-protected-resource`. */
    resourceMetadata: (): Response =>
      json(
        {
          resource: config.resource,
          resource_name: config.name,
          authorization_servers: [config.url],
          scopes_supported: scopes,
          bearer_methods_supported: ["header"],
        },
        200,
        "max-age=3600",
      ),
  };

  return { handlers, pending, approve, deny, verifyAccessToken, revokeConnection };
}

export type OAuthServer = ReturnType<typeof createOAuthServer>;
