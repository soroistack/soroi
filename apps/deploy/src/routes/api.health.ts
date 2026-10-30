import { createFileRoute } from "@tanstack/react-router";
import { agentBinaryFromEnv } from "~/features/databases/server/agent-binary";
import { pool } from "~/platform/db";
import { checkHealth } from "~/platform/health";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const result = await checkHealth({
          pingDatabase: () => pool.query("select 1"),
          agentBuilt: async () => (await agentBinaryFromEnv()) !== null,
        });
        return Response.json(result.body, {
          status: result.status,
          headers: { "cache-control": "no-store" },
        });
      },
    },
  },
});
