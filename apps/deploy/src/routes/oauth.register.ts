import { createFileRoute } from "@tanstack/react-router";
import { preflight, register } from "~/features/mcp/server/oauth-endpoints";
import { db } from "~/platform/db";

export const Route = createFileRoute("/oauth/register")({
  server: {
    handlers: {
      POST: ({ request }) => register(request, db),
      OPTIONS: () => preflight(),
    },
  },
});
