import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { and, eq, gt, isNull, lt, or } from "drizzle-orm";
import { z } from "zod/v4";
import {
  McpGrant,
  OauthAuthorization,
  OauthClient,
  OauthToken,
} from "~/features/mcp/server/schema";
import { hashToken, tokenMatchesHash } from "~/platform/encryption";

// Deploy's OAuth 2.1 authorization server for MCP clients: dynamic client registration (RFC 7591),
// the authorization code flow with PKCE S256 only, refresh token rotation and revocation (RFC 7009).
// The person signs in through Soroi Account; Deploy's consent page picks workspace, scope and cap.

export const ACCESS_TOKEN_TTL_SECONDS = 3600;
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 3600;
const CONSENT_TTL_MS = 10 * 60_000;
const CODE_TTL_MS = 5 * 60_000;
const MAX_REDIRECT_URIS = 10;

export type OAuthErrorCode =
  | "invalid_request"
  | "invalid_client"
  | "invalid_grant"
  | "unsupported_grant_type"
  | "invalid_redirect_uri"
  | "invalid_client_metadata";

export interface OAuthFailure {
  ok: false;
  status: 400 | 401;
  error: OAuthErrorCode;
  description: string;
}

function fail(
  error: OAuthErrorCode,
  description: string,
  status: 400 | 401 = 400,
): OAuthFailure {
  return { ok: false, status, error, description };
}

function secureToken() {
  return randomBytes(32).toString("base64url");
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const BLOCKED_SCHEMES = new Set([
  "javascript:",
  "data:",
  "file:",
  "vbscript:",
  "blob:",
  "about:",
  "ws:",
  "wss:",
  "ftp:",
]);

// Null when the URI may be a redirect target: https, http on a loopback host,
// or a private-use scheme of a native app (RFC 8252, e.g. cursor://).
export function redirectUriProblem(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "is not a URL";
  }
  if (value.length > 2000) return "is too long";
  if (url.hash) return "has a fragment";
  if (url.protocol === "https:") return null;
  if (url.protocol === "http:") {
    return LOOPBACK_HOSTS.has(url.hostname)
      ? null
      : "must use https outside localhost";
  }
  if (BLOCKED_SCHEMES.has(url.protocol)) return "uses a blocked scheme";
  return null;
}

// Exact match. Loopback redirects may use another port (RFC 8252 section 7.3).
export function redirectUriMatches(registered: string, requested: string) {
  if (registered === requested) return true;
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

export function pkceChallengeOf(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;
const CHALLENGE = /^[A-Za-z0-9\-_]{43}$/;

const registrationSchema = z.object({
  redirect_uris: z.array(z.string()).min(1).max(MAX_REDIRECT_URIS),
  client_name: z.string().trim().max(100).optional(),
  token_endpoint_auth_method: z
    .enum(["none", "client_secret_post", "client_secret_basic"])
    .default("none"),
  grant_types: z
    .array(z.string())
    .default(["authorization_code", "refresh_token"]),
  response_types: z.array(z.string()).default(["code"]),
});

// RFC 7591. Anyone may register, so the endpoint is rate limited per IP (oauth-endpoints.ts).
export async function registerClient(
  db: DbOrTx,
  body: unknown,
  now = new Date(),
) {
  const parsed = registrationSchema.safeParse(body);
  if (!parsed.success) {
    return fail("invalid_client_metadata", "The client metadata is not valid.");
  }
  const metadata = parsed.data;
  for (const uri of metadata.redirect_uris) {
    const problem = redirectUriProblem(uri);
    if (problem) {
      return fail("invalid_redirect_uri", `The redirect URI ${problem}.`);
    }
  }
  const unsupportedGrant = metadata.grant_types.find(
    (grant) => grant !== "authorization_code" && grant !== "refresh_token",
  );
  if (unsupportedGrant || metadata.response_types.some((t) => t !== "code")) {
    return fail(
      "invalid_client_metadata",
      "Only the authorization code flow with refresh tokens is supported.",
    );
  }
  const clientId = randomUUID();
  const secret =
    metadata.token_endpoint_auth_method === "none" ? null : secureToken();
  await db.insert(OauthClient).values({
    clientId,
    clientSecretHash: secret ? hashToken(secret) : null,
    name: metadata.client_name === "" ? null : (metadata.client_name ?? null),
    redirectUris: metadata.redirect_uris,
    createdAt: now,
  });
  return {
    ok: true as const,
    client: {
      client_id: clientId,
      client_id_issued_at: Math.floor(now.getTime() / 1000),
      ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
      client_name: metadata.client_name,
      redirect_uris: metadata.redirect_uris,
      token_endpoint_auth_method: metadata.token_endpoint_auth_method,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
  };
}

export async function getClient(db: DbOrTx, clientId: string) {
  const [client] = await db
    .select()
    .from(OauthClient)
    .where(eq(OauthClient.clientId, clientId));
  return client ?? null;
}

export type AuthorizeCheck =
  | {
      ok: true;
      request: {
        clientId: string;
        redirectUri: string;
        state: string | null;
        codeChallenge: string;
        scope: string;
      };
    }
  // The client or redirect URI is unknown: show an error page, never redirect.
  | { ok: false; kind: "page"; message: string }
  // The redirect URI is known: send the error back to the client.
  | { ok: false; kind: "redirect"; location: string };

export function redirectWith(uri: string, params: Record<string, string>) {
  const url = new URL(uri);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

// Checks an /oauth/authorize request before anyone signs in.
export async function checkAuthorizeRequest(
  db: DbOrTx,
  params: URLSearchParams,
): Promise<AuthorizeCheck> {
  const clientId = params.get("client_id") ?? "";
  const client = clientId ? await getClient(db, clientId) : null;
  if (!client) {
    return {
      ok: false,
      kind: "page",
      message: "This agent is not registered. Connect it again.",
    };
  }
  const requested = params.get("redirect_uri");
  const redirectUri = requested
    ? client.redirectUris.find((uri) => redirectUriMatches(uri, requested)) &&
      requested
    : client.redirectUris.length === 1
      ? client.redirectUris[0]
      : null;
  if (!redirectUri) {
    return {
      ok: false,
      kind: "page",
      message: "The agent asked to return to an address it did not register.",
    };
  }
  const state = params.get("state");
  const refuse = (error: string, description: string): AuthorizeCheck => ({
    ok: false,
    kind: "redirect",
    location: redirectWith(redirectUri, {
      error,
      error_description: description,
      ...(state ? { state } : {}),
    }),
  });
  if (params.get("response_type") !== "code") {
    return refuse(
      "unsupported_response_type",
      "Only response_type=code is supported.",
    );
  }
  const codeChallenge = params.get("code_challenge") ?? "";
  if (
    params.get("code_challenge_method") !== "S256" ||
    !CHALLENGE.test(codeChallenge)
  ) {
    return refuse("invalid_request", "PKCE with S256 is required.");
  }
  return {
    ok: true,
    request: {
      clientId: client.clientId,
      redirectUri,
      state,
      codeChallenge,
      scope: (params.get("scope") ?? "").slice(0, 500),
    },
  };
}

// Stores the checked request for the signed-in person. Its id is the consent page's code.
export async function createAuthorization(
  db: DbOrTx,
  request: Extract<AuthorizeCheck, { ok: true }>["request"],
  userId: string,
  now = new Date(),
) {
  const [row] = await db
    .insert(OauthAuthorization)
    .values({
      ...request,
      userId,
      expiresAt: new Date(now.getTime() + CONSENT_TTL_MS),
      createdAt: now,
    })
    .returning({ id: OauthAuthorization.id });
  if (!row) throw new Error("OAuth authorization insert returned no row.");
  return row.id;
}

// A pending consent of this person: not expired and not answered yet.
export async function findPendingAuthorization(
  db: DbOrTx,
  args: { consentCode: string; userId: string },
  now = new Date(),
) {
  if (!z.uuid().safeParse(args.consentCode).success) return null;
  const [row] = await db
    .select({
      authorization: OauthAuthorization,
      clientName: OauthClient.name,
    })
    .from(OauthAuthorization)
    .innerJoin(
      OauthClient,
      eq(OauthClient.clientId, OauthAuthorization.clientId),
    )
    .where(
      and(
        eq(OauthAuthorization.id, args.consentCode),
        eq(OauthAuthorization.userId, args.userId),
        isNull(OauthAuthorization.codeHash),
      ),
    );
  if (!row) return null;
  return {
    ...row,
    expired: row.authorization.expiresAt.getTime() <= now.getTime(),
  };
}

// Turns the answered consent into a one-time code and returns where the browser goes next.
export async function issueAuthorizationCode(
  tx: DbOrTx,
  args: { authorizationId: string; grantId: string },
  now = new Date(),
) {
  const code = secureToken();
  const [row] = await tx
    .update(OauthAuthorization)
    .set({
      codeHash: hashToken(code),
      grantId: args.grantId,
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    })
    .where(
      and(
        eq(OauthAuthorization.id, args.authorizationId),
        isNull(OauthAuthorization.codeHash),
      ),
    )
    .returning();
  if (!row) throw new Error("The consent was answered twice.");
  return redirectWith(row.redirectUri, {
    code,
    ...(row.state ? { state: row.state } : {}),
  });
}

// Deletes the consent and returns the client's redirect with access_denied.
export async function denyAuthorization(
  db: DbOrTx,
  args: { consentCode: string; userId: string },
) {
  if (!z.uuid().safeParse(args.consentCode).success) return null;
  const [row] = await db
    .delete(OauthAuthorization)
    .where(
      and(
        eq(OauthAuthorization.id, args.consentCode),
        eq(OauthAuthorization.userId, args.userId),
        isNull(OauthAuthorization.codeHash),
      ),
    )
    .returning();
  if (!row) return null;
  return redirectWith(row.redirectUri, {
    error: "access_denied",
    ...(row.state ? { state: row.state } : {}),
  });
}

interface ClientCredentials {
  clientId: string | null;
  clientSecret: string | null;
}

// client_secret_basic (RFC 6749 2.3.1: the parts are form-encoded) or client_id/client_secret in the body.
export function clientCredentialsOf(
  headers: Headers,
  body: URLSearchParams,
): ClientCredentials {
  const basic = /^Basic\s+(\S+)$/i.exec(headers.get("authorization") ?? "");
  if (basic?.[1]) {
    const decoded = Buffer.from(basic[1], "base64").toString("utf8");
    const split = decoded.indexOf(":");
    if (split > 0) {
      const decode = (value: string) => {
        try {
          return decodeURIComponent(value.replace(/\+/g, " "));
        } catch {
          return value;
        }
      };
      return {
        clientId: decode(decoded.slice(0, split)),
        clientSecret: decode(decoded.slice(split + 1)),
      };
    }
  }
  return {
    clientId: body.get("client_id"),
    clientSecret: body.get("client_secret"),
  };
}

async function authenticateClient(db: DbOrTx, credentials: ClientCredentials) {
  if (!credentials.clientId) return null;
  const client = await getClient(db, credentials.clientId);
  if (!client) return null;
  if (client.clientSecretHash) {
    if (
      !credentials.clientSecret ||
      !tokenMatchesHash(credentials.clientSecret, client.clientSecretHash)
    ) {
      return null;
    }
  }
  return client;
}

async function hasActiveGrant(db: DbOrTx, userId: string, clientId: string) {
  const [grant] = await db
    .select({ id: McpGrant.id })
    .from(McpGrant)
    .where(
      and(
        eq(McpGrant.userId, userId),
        eq(McpGrant.oauthClientId, clientId),
        isNull(McpGrant.revokedAt),
      ),
    );
  return Boolean(grant);
}

async function issueTokens(
  tx: DbOrTx,
  args: { clientId: string; userId: string; scope: string },
  now: Date,
) {
  const accessToken = secureToken();
  const refreshToken = secureToken();
  await tx.insert(OauthToken).values({
    accessTokenHash: hashToken(accessToken),
    refreshTokenHash: hashToken(refreshToken),
    clientId: args.clientId,
    userId: args.userId,
    scope: args.scope,
    accessExpiresAt: new Date(now.getTime() + ACCESS_TOKEN_TTL_SECONDS * 1000),
    refreshExpiresAt: new Date(
      now.getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000,
    ),
    createdAt: now,
  });
  // Rotated rows only matter for reuse detection while their refresh token could still be valid.
  await tx
    .delete(OauthToken)
    .where(
      and(
        eq(OauthToken.clientId, args.clientId),
        eq(OauthToken.userId, args.userId),
        or(
          lt(OauthToken.refreshExpiresAt, now),
          and(
            isNull(OauthToken.refreshExpiresAt),
            lt(OauthToken.accessExpiresAt, now),
          ),
        ),
      ),
    );
  return {
    access_token: accessToken,
    token_type: "Bearer" as const,
    expires_in: ACCESS_TOKEN_TTL_SECONDS,
    refresh_token: refreshToken,
    scope: args.scope,
  };
}

export async function revokeClientTokens(
  db: DbOrTx,
  args: { clientId: string; userId: string },
) {
  await db
    .delete(OauthToken)
    .where(
      and(
        eq(OauthToken.clientId, args.clientId),
        eq(OauthToken.userId, args.userId),
      ),
    );
  await db
    .delete(OauthAuthorization)
    .where(
      and(
        eq(OauthAuthorization.clientId, args.clientId),
        eq(OauthAuthorization.userId, args.userId),
      ),
    );
}

async function exchangeCode(
  db: DbOrTx,
  clientId: string,
  body: URLSearchParams,
  now: Date,
) {
  const code = body.get("code");
  const verifier = body.get("code_verifier") ?? "";
  if (!code || !VERIFIER.test(verifier)) {
    return fail(
      "invalid_request",
      "code and a valid code_verifier are needed.",
    );
  }
  return db.transaction(async (tx) => {
    // Deleting the row makes the code single-use, even for two requests at once.
    const [row] = await tx
      .delete(OauthAuthorization)
      .where(eq(OauthAuthorization.codeHash, hashToken(code)))
      .returning();
    if (
      !row ||
      row.clientId !== clientId ||
      row.expiresAt.getTime() <= now.getTime()
    ) {
      return fail("invalid_grant", "The code is not valid.");
    }
    const redirectUri = body.get("redirect_uri");
    if (redirectUri !== null && redirectUri !== row.redirectUri) {
      return fail("invalid_grant", "redirect_uri does not match.");
    }
    if (pkceChallengeOf(verifier) !== row.codeChallenge) {
      return fail("invalid_grant", "code_verifier does not match.");
    }
    if (!(await hasActiveGrant(tx, row.userId, clientId))) {
      return fail("invalid_grant", "The connection was removed.");
    }
    return {
      ok: true as const,
      tokens: await issueTokens(
        tx,
        { clientId, userId: row.userId, scope: row.scope },
        now,
      ),
    };
  });
}

async function refreshTokens(
  db: DbOrTx,
  clientId: string,
  body: URLSearchParams,
  now: Date,
) {
  const refreshToken = body.get("refresh_token");
  if (!refreshToken) return fail("invalid_request", "refresh_token is needed.");
  const [row] = await db
    .select()
    .from(OauthToken)
    .where(eq(OauthToken.refreshTokenHash, hashToken(refreshToken)));
  if (!row || row.clientId !== clientId) {
    return fail("invalid_grant", "The refresh token is not valid.");
  }
  if (row.rotatedAt) {
    // A used refresh token came back: someone may have copied it. End the whole connection's tokens.
    await revokeClientTokens(db, { clientId, userId: row.userId });
    return fail("invalid_grant", "The refresh token was already used.");
  }
  if (
    !row.refreshExpiresAt ||
    row.refreshExpiresAt.getTime() <= now.getTime()
  ) {
    return fail("invalid_grant", "The refresh token expired.");
  }
  if (!(await hasActiveGrant(db, row.userId, clientId))) {
    return fail("invalid_grant", "The connection was removed.");
  }
  return db.transaction(async (tx) => {
    const [rotated] = await tx
      .update(OauthToken)
      .set({ rotatedAt: now })
      .where(and(eq(OauthToken.id, row.id), isNull(OauthToken.rotatedAt)))
      .returning({ id: OauthToken.id });
    if (!rotated)
      return fail("invalid_grant", "The refresh token was already used.");
    return {
      ok: true as const,
      tokens: await issueTokens(
        tx,
        { clientId, userId: row.userId, scope: row.scope },
        now,
      ),
    };
  });
}

// The token endpoint: authorization_code and refresh_token grants.
export async function exchangeToken(
  db: DbOrTx,
  args: { headers: Headers; body: URLSearchParams },
  now = new Date(),
) {
  const client = await authenticateClient(
    db,
    clientCredentialsOf(args.headers, args.body),
  );
  if (!client) return fail("invalid_client", "Unknown client.", 401);
  switch (args.body.get("grant_type")) {
    case "authorization_code":
      return exchangeCode(db, client.clientId, args.body, now);
    case "refresh_token":
      return refreshTokens(db, client.clientId, args.body, now);
    default:
      return fail(
        "unsupported_grant_type",
        "Use authorization_code or refresh_token.",
      );
  }
}

// RFC 7009. Answers ok for unknown tokens too, so callers learn nothing.
export async function revokeToken(
  db: DbOrTx,
  args: { headers: Headers; body: URLSearchParams },
) {
  const client = await authenticateClient(
    db,
    clientCredentialsOf(args.headers, args.body),
  );
  if (!client) return fail("invalid_client", "Unknown client.", 401);
  const token = args.body.get("token");
  if (!token) return { ok: true as const };
  const hash = hashToken(token);
  await db
    .delete(OauthToken)
    .where(
      and(
        eq(OauthToken.clientId, client.clientId),
        or(
          eq(OauthToken.accessTokenHash, hash),
          eq(OauthToken.refreshTokenHash, hash),
        ),
      ),
    );
  return { ok: true as const };
}

// The live access token's client and user, or null.
export async function findAccessToken(
  db: DbOrTx,
  token: string,
  now = new Date(),
) {
  const [row] = await db
    .select({ clientId: OauthToken.clientId, userId: OauthToken.userId })
    .from(OauthToken)
    .where(
      and(
        eq(OauthToken.accessTokenHash, hashToken(token)),
        gt(OauthToken.accessExpiresAt, now),
      ),
    );
  return row ?? null;
}
