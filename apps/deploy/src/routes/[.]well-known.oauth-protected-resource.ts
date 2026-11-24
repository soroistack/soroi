import { createFileRoute } from "@tanstack/react-router";
import { protectedResourceMetadata } from "~/features/mcp/server/oauth-endpoints";

export const Route = createFileRoute("/.well-known/oauth-protected-resource")({
  server: { handlers: { GET: () => protectedResourceMetadata() } },
});
