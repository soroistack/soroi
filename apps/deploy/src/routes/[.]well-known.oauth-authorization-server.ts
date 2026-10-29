import { createFileRoute } from "@tanstack/react-router";
import { authorizationServerMetadata } from "~/features/mcp/server/oauth-endpoints";

export const Route = createFileRoute("/.well-known/oauth-authorization-server")(
  {
    server: { handlers: { GET: () => authorizationServerMetadata() } },
  },
);
