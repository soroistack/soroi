import type { DbOrTx } from "~/platform/db";
import { appUrl } from "@soroi/suite/urls";
import { viewerFromHeaders } from "~/features/accounts/server/auth";
import { MCP_PATH } from "~/features/mcp/mcp";
import { MCP_CORS_HEADERS } from "~/features/mcp/server/mcp-server";
import {
  checkAuthorizeRequest,
  createAuthorization,
  exchangeToken,
  registerClient,
  revokeToken,
} from "~/features/mcp/server/oauth";
import { createRateLimit } from "~/features/mcp/server/rate-limit";
import { env } from "~/platform/env";

export const DOKKR_AUTHORIZE_PATH = "/oauth/authorize";
export const OAUTH_TOKEN_PATH = "/oauth/token";
export const OAUTH_REGISTER_PATH = "/oauth/register";
export const OAUTH_REVOKE_PATH = "/oauth/revoke";
const SCOPES = ["offline_access"];

// Registration needs no sign-in, so it gets a tight limit. Token calls are limited against code guessing.
const takeRegistration = createRateLimit({ max: 20, windowMs: 3_600_000 });
const takeTokenCall = createRateLimit({ max: 120, windowMs: 60_000 });

// Caddy replaces X-Forwarded-For with the real client IP.
function clientKey(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  );
}

function json(body: unknown, init: { status?: number; cache?: string } = {}) {
  return Response.json(body, {
    status: init.status ?? 200,
    headers: { ...MCP_CORS_HEADERS, "Cache-Control": init.cache ?? "no-store" },
  });
}

function oauthError(failure: {
  status: number;
  error: string;
  description: string;
}) {
  return json(
    { error: failure.error, error_description: failure.description },
    { status: failure.status },
  );
}

function redirect(location: string) {
  return new Response(null, { status: 302, headers: { Location: location } });
}

export function preflight() {
  return new Response(null, { status: 204, headers: MCP_CORS_HEADERS });
}

// RFC 9728 metadata for the MCP endpoint.
export function protectedResourceMetadata() {
  return json(
    {
      resource: `${env.BASE_URL}${MCP_PATH}`,
      resource_name: "Soroi Deploy",
      authorization_servers: [env.BASE_URL],
      scopes_supported: SCOPES,
      bearer_methods_supported: ["header"],
    },
    { cache: "max-age=3600" },
  );
}

// RFC 8414 metadata of Deploy's own authorization server.
export function authorizationServerMetadata() {
  const authMethods = ["none", "client_secret_post", "client_secret_basic"];
  return json(
    {
      issuer: env.BASE_URL,
      authorization_endpoint: `${env.BASE_URL}${DOKKR_AUTHORIZE_PATH}`,
      token_endpoint: `${env.BASE_URL}${OAUTH_TOKEN_PATH}`,
      registration_endpoint: `${env.BASE_URL}${OAUTH_REGISTER_PATH}`,
      revocation_endpoint: `${env.BASE_URL}${OAUTH_REVOKE_PATH}`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: authMethods,
      revocation_endpoint_auth_methods_supported: authMethods,
      scopes_supported: SCOPES,
    },
    { cache: "max-age=3600" },
  );
}

async function formBody(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const value: unknown = await request.json().catch(() => null);
    const params = new URLSearchParams();
    if (value && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (typeof item === "string") params.set(key, item);
      }
    }
    return params;
  }
  return new URLSearchParams(await request.text());
}

export async function register(request: Request, db: DbOrTx) {
  if (!takeRegistration(clientKey(request))) {
    return json(
      { error: "rate_limited", error_description: "Try again later." },
      { status: 429 },
    );
  }
  const body: unknown = await request.json().catch(() => null);
  const result = await registerClient(db, body);
  if (!result.ok) return oauthError(result);
  return json(result.client, { status: 201 });
}

function errorPage(message: string) {
  return new Response(`Soroi Deploy could not connect the agent. ${message}`, {
    status: 400,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

// Checks the client first, then sends signed-out people to the Soroi Account login and back here.
// A signed-in person lands on the consent page, which always asks.
export async function authorize(request: Request, db: DbOrTx) {
  const url = new URL(request.url);
  const check = await checkAuthorizeRequest(db, url.searchParams);
  if (!check.ok) {
    return check.kind === "page"
      ? errorPage(check.message)
      : redirect(check.location);
  }
  const viewer = await viewerFromHeaders(request.headers);
  if (!viewer) {
    const back = `${env.BASE_URL}${DOKKR_AUTHORIZE_PATH}${url.search}`;
    return redirect(
      appUrl(
        "account",
        env.SOROI_DOMAIN,
        `/login?next=${encodeURIComponent(back)}`,
      ),
    );
  }
  const consentCode = await createAuthorization(
    db,
    check.request,
    viewer.user.id,
  );
  return redirect(
    `/oauth/consent?consent_code=${encodeURIComponent(consentCode)}`,
  );
}

export async function token(request: Request, db: DbOrTx) {
  if (!takeTokenCall(clientKey(request))) {
    return json(
      { error: "rate_limited", error_description: "Try again later." },
      { status: 429 },
    );
  }
  const result = await exchangeToken(db, {
    headers: request.headers,
    body: await formBody(request),
  });
  if (!result.ok) return oauthError(result);
  return json(result.tokens);
}

export async function revoke(request: Request, db: DbOrTx) {
  const result = await revokeToken(db, {
    headers: request.headers,
    body: await formBody(request),
  });
  if (!result.ok) return oauthError(result);
  return new Response(null, { status: 200, headers: MCP_CORS_HEADERS });
}
