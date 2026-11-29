import { createFileRoute } from "@tanstack/react-router";
import { preflight, revoke } from "~/features/mcp/server/oauth-endpoints";
import { db } from "~/platform/db";

export const Route = createFileRoute("/oauth/revoke")({
  server: {
    handlers: {
      POST: ({ request }) => revoke(request, db),
      OPTIONS: () => preflight(),
    },
  },
});
