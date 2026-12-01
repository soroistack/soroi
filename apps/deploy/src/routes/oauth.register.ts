import { createFileRoute } from "@tanstack/react-router";
import { oauthEndpoint } from "~/features/mcp/server/oauth-endpoints";

export const Route = createFileRoute("/oauth/register")({
  server: {
    handlers: {
      POST: ({ request }) => oauthEndpoint("register", request),
      OPTIONS: ({ request }) => oauthEndpoint("preflight", request),
    },
  },
});
