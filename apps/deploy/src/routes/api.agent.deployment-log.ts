import { createFileRoute } from "@tanstack/react-router";
import { defaultAgentApi } from "~/features/databases/server/agent-api";
import { db } from "~/platform/db";

// Host agents post build and deploy logs here with their own token, never with a session.
export const Route = createFileRoute("/api/agent/deployment-log")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown = null;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "invalid_json" }, { status: 400 });
        }
        const result = await defaultAgentApi.deploymentLog(db, {
          body,
          authorization: request.headers.get("authorization"),
        });
        return Response.json(result.body, { status: result.status });
      },
    },
  },
});
