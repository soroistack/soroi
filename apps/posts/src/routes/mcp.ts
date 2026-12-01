import { createFileRoute } from "@tanstack/react-router";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";

export const Route = createFileRoute("/mcp")({
  server: {
    handlers: {
      GET: ({ request }) => handleMcpRequest(request),
      POST: ({ request }) => handleMcpRequest(request),
      OPTIONS: ({ request }) => handleMcpRequest(request),
    },
  },
});
