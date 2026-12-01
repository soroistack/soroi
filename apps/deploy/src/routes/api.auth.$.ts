import { createFileRoute } from "@tanstack/react-router";
import { oauthEndpoint } from "~/features/mcp/server/oauth-endpoints";

// better-auth's old MCP token endpoint. Agents connected before the move to Soroi Account may
// still refresh here with their copied tokens. Everything else under /api/auth is gone.
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        params._splat === "mcp/token"
          ? oauthEndpoint("token", request)
          : new Response(null, { status: 404 }),
      OPTIONS: ({ request }) => oauthEndpoint("preflight", request),
    },
  },
});
