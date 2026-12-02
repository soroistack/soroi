import { createFileRoute } from "@tanstack/react-router";
import { oauthEndpoint } from "~/features/mcp/server/oauth";

export const Route = createFileRoute("/oauth/revoke")({
  server: {
    handlers: {
      POST: ({ request }) => oauthEndpoint("revoke", request),
      OPTIONS: ({ request }) => oauthEndpoint("preflight", request),
    },
  },
});
