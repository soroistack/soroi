import { createFileRoute } from "@tanstack/react-router";
import { oauthEndpoint } from "~/features/mcp/server/oauth-endpoints";

export const Route = createFileRoute("/oauth/authorize")({
  server: {
    handlers: { GET: ({ request }) => oauthEndpoint("authorize", request) },
  },
});
