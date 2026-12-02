import { createFileRoute } from "@tanstack/react-router";
import { handleMcpRequest } from "~/features/mcp/server/gateway";

const handle = ({ request }: { request: Request }) => handleMcpRequest(request);

export const Route = createFileRoute("/mcp")({
  server: {
    handlers: { GET: handle, POST: handle, DELETE: handle, OPTIONS: handle },
  },
});
