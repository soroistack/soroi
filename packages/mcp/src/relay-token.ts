import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import type { McpAppId, RelayAccess } from "./apps";
import { isMcpApp } from "./apps";

// Account signs one relay token per forwarded MCP call. The app trusts it instead of its own login.
// Every Soroi app has the shared AUTH_SECRET; the key comes from it, so no new secret is needed.

export const RELAY_TOKEN_SECONDS = 60;

const VERSION = "smr1";

export type RelayClaims = {
  app: McpAppId;
  userId: string;
  workspaceId: string;
  access: RelayAccess;
  // One agent of one person, e.g. Claude Code on one computer. Stable until the person revokes it.
  connectionId: string;
  clientName: string;
};

type Payload = RelayClaims & { exp: number };

function relayKey(secret: string) {
  if (secret.length < 32) throw new Error("The relay secret must have at least 32 characters.");
  return Buffer.from(hkdfSync("sha256", secret, "", "soroi-mcp-relay", 32));
}

function sign(secret: string, body: string) {
  return createHmac("sha256", relayKey(secret)).update(`${VERSION}.${body}`).digest("base64url");
}

export function signRelayToken(secret: string, claims: RelayClaims, now = new Date()) {
  const payload: Payload = { ...claims, exp: Math.floor(now.getTime() / 1000) + RELAY_TOKEN_SECONDS };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${VERSION}.${body}.${sign(secret, body)}`;
}

function parsePayload(body: string): Payload | null {
  try {
    const value: unknown = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof value !== "object" || value === null) return null;
    const p = value as Record<string, unknown>;
    const strings = ["userId", "workspaceId", "connectionId", "clientName"] as const;
    if (!strings.every((key) => typeof p[key] === "string" && p[key] !== "")) return null;
    if (typeof p.app !== "string" || !isMcpApp(p.app)) return null;
    if (p.access !== "read" && p.access !== "write") return null;
    if (typeof p.exp !== "number") return null;
    return p as Payload;
  } catch {
    return null;
  }
}

// Returns the claims when the token is Account's, unexpired and meant for this app. Else null.
export function verifyRelayToken(
  secret: string,
  token: string,
  app: McpAppId,
  now = new Date(),
): RelayClaims | null {
  const [version, body, signature, extra] = token.split(".");
  if (version !== VERSION || !body || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(secret, body));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const payload = parsePayload(body);
  if (!payload || payload.app !== app) return null;
  if (payload.exp <= Math.floor(now.getTime() / 1000)) return null;
  const { exp: _exp, ...claims } = payload;
  return claims;
}

// Reads `Authorization: Bearer <relay token>` of a request that Account forwarded.
export function relayClaimsFromRequest(
  request: Request,
  secret: string,
  app: McpAppId,
  now = new Date(),
): RelayClaims | null {
  const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "");
  return match?.[1] ? verifyRelayToken(secret, match[1], app, now) : null;
}

// The answer an app gives a call that did not come through Account.
export function relayRefused() {
  return Response.json(
    {
      jsonrpc: "2.0",
      error: { code: -32001, message: "Connect your agent to the Soroi MCP at account.soroi.dev/mcp." },
      id: null,
    },
    { status: 401 },
  );
}
