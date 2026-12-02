import { createFileRoute } from "@tanstack/react-router";
import { oauthEndpoint } from "~/features/mcp/server/oauth";

export const Route = createFileRoute("/oauth/token")({
  server: {
    handlers: {
      POST: ({ request }) => oauthEndpoint("token", request),
      OPTIONS: ({ request }) => oauthEndpoint("preflight", request),
    },
  },
});
