import { createFileRoute } from "@tanstack/react-router";
import { authorize } from "~/features/mcp/server/oauth-endpoints";

export const Route = createFileRoute("/oauth/authorize")({
  server: { handlers: { GET: ({ request }) => authorize(request) } },
});
