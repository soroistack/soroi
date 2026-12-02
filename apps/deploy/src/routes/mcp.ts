import { createFileRoute } from "@tanstack/react-router";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const handle = ({ request }: { request: Request }) =>
  handleMcpRequest(request, {
    db,
    baseUrl: env.BASE_URL,
    secret: env.AUTH_SECRET,
  });

export const Route = createFileRoute("/mcp")({
  server: {
    handlers: { GET: handle, POST: handle, DELETE: handle },
  },
});
