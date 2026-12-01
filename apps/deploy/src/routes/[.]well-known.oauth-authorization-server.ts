import { createFileRoute } from "@tanstack/react-router";
import { oauthEndpoint } from "~/features/mcp/server/oauth-endpoints";

export const Route = createFileRoute("/.well-known/oauth-authorization-server")(
  {
    server: {
      handlers: {
        GET: ({ request }) => oauthEndpoint("serverMetadata", request),
      },
    },
  },
);
