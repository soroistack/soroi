import { createFileRoute } from "@tanstack/react-router";
import { handleGuestMcpRequest } from "~/features/mcp/server/mcp-server";

export const Route = createFileRoute("/mcp_/$ticket")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        handleGuestMcpRequest(request, params.ticket),
      POST: ({ request, params }) =>
        handleGuestMcpRequest(request, params.ticket),
    },
  },
});
