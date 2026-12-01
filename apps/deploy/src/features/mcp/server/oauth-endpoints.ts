import type { OAuthServer } from "@soroi/auth";
import { deployOAuth } from "~/features/mcp/server/oauth";
import { db } from "~/platform/db";

let server: Promise<OAuthServer> | null = null;

// One instance, because its rate limits are in memory.
function oauthServer() {
  server ??= deployOAuth(db);
  return server;
}

// Runs one endpoint of the OAuth server, e.g. "token", for a route.
export async function oauthEndpoint(
  name: keyof OAuthServer["handlers"],
  request: Request,
) {
  const { handlers } = await oauthServer();
  return handlers[name](request);
}
