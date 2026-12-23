import { createFileRoute } from "@tanstack/react-router";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const handle = ({ request }: { request: Request }) =>
  env.DEPLOY_RELAY_SECRET
    ? handleMcpRequest(request, {
        db,
        baseUrl: env.BASE_URL,
        secret: env.DEPLOY_RELAY_SECRET,
      })
    : new Response(null, { status: 503 });

export const Route = createFileRoute("/mcp")({
  server: {
    handlers: { GET: handle, POST: handle, DELETE: handle },
  },
});
