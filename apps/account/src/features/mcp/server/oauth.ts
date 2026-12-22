import type { OAuthServer } from "@soroi/auth";
import { createOAuthServer, pg } from "@soroi/auth";
import { MCP_PATH } from "~/features/mcp/mcp";
import { hasActiveConnection } from "~/features/mcp/server/connections";
import { auth } from "~/platform/auth";
import { lockedRequest } from "~/platform/browser-lock";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

export const MCP_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
};

let server: OAuthServer | null = null;

// The OAuth 2.1 server that MCP clients sign in with. One instance, because its rate limits are in memory.
// Its clients and tokens live in the "auth" schema; the connection and its access live in "mcp".
export function mcpOAuth() {
  server ??= createOAuthServer({
    url: env.BASE_URL,
    resource: `${env.BASE_URL}${MCP_PATH}`,
    name: "Soroi",
    db: pg(pool),
    consentPage: "/connect",
    viewer: async (request) => {
      const current = await auth.withRequest(lockedRequest(request)).session();
      // An API token cannot connect agents: only a person in a browser can.
      return current && current.session.method !== "token"
        ? { id: current.user.id }
        : null;
    },
    signIn: (back) => `/login?next=${encodeURIComponent(back)}`,
    isConnected: (db, { userId, clientId }) =>
      hasActiveConnection(db, { userId, clientId }),
    headers: MCP_CORS_HEADERS,
  });
  return server;
}

export function oauthEndpoint(
  name: keyof OAuthServer["handlers"],
  request: Request,
) {
  return mcpOAuth().handlers[name](request);
}
