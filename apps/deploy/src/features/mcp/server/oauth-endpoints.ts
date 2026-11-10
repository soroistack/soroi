import { auth } from "~/features/accounts/server/auth";
import { MCP_PATH } from "~/features/mcp/mcp";
import { MCP_CORS_HEADERS } from "~/features/mcp/server/mcp-server";
import { env } from "~/platform/env";

const AUTH_BASE_PATH = "/api/auth";

// Dokkr's own authorize step. It always asks for consent, so the user picks workspace, scope and spend cap.
export const ORBIT_AUTHORIZE_PATH = "/oauth/authorize";

function json(body: unknown) {
  return Response.json(body, {
    headers: { ...MCP_CORS_HEADERS, "Cache-Control": "max-age=3600" },
  });
}

function redirect(location: string) {
  return new Response(null, { status: 302, headers: { Location: location } });
}

// RFC 9728 metadata for the MCP endpoint.
export function protectedResourceMetadata() {
  return json({
    resource: `${env.BASE_URL}${MCP_PATH}`,
    resource_name: "Dokkr",
    authorization_servers: [env.BASE_URL],
    scopes_supported: ["openid", "profile", "email", "offline_access"],
    bearer_methods_supported: ["header"],
  });
}

// RFC 8414 metadata from the better-auth MCP plugin, with Dokkr's authorize step in front of the plugin's.
export async function authorizationServerMetadata() {
  const metadata = await auth.api.getMcpOAuthConfig();
  return json({
    ...metadata,
    authorization_endpoint: `${env.BASE_URL}${ORBIT_AUTHORIZE_PATH}`,
  });
}

// Signed-out users sign in first and come back here.
// Then the plugin's authorize endpoint runs with prompt=consent and sends the user to /oauth/consent.
export async function authorize(request: Request) {
  const url = new URL(request.url);
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    const back = `${ORBIT_AUTHORIZE_PATH}${url.search}`;
    return redirect(`/sign-in?redirect=${encodeURIComponent(back)}`);
  }
  const params = new URLSearchParams(url.search);
  params.set("prompt", "consent");
  return redirect(`${AUTH_BASE_PATH}/mcp/authorize?${params.toString()}`);
}
