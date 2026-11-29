import { createFileRoute } from "@tanstack/react-router";
import { preflight, token } from "~/features/mcp/server/oauth-endpoints";
import { db } from "~/platform/db";

export const Route = createFileRoute("/oauth/token")({
  server: {
    handlers: {
      POST: ({ request }) => token(request, db),
      OPTIONS: () => preflight(),
    },
  },
});
