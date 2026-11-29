import { createFileRoute } from "@tanstack/react-router";
import { preflight, token } from "~/features/mcp/server/oauth-endpoints";
import { db } from "~/platform/db";

// better-auth's old MCP token endpoint. Agents connected before the move to Soroi Account may
// still refresh here with their copied tokens. Everything else under /api/auth is gone.
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        params._splat === "mcp/token"
          ? token(request, db)
          : new Response(null, { status: 404 }),
      OPTIONS: () => preflight(),
    },
  },
});
