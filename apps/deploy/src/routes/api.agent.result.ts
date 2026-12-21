import { createFileRoute } from "@tanstack/react-router";
import {
  clientIp,
  defaultAgentApi,
} from "~/features/databases/server/agent-api";
import { db } from "~/platform/db";

// Database agents call this. They authenticate with their own token, never with a session.
export const Route = createFileRoute("/api/agent/result")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown = null;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "invalid_json" }, { status: 400 });
        }
        const result = await defaultAgentApi.result(db, {
          body,
          authorization: request.headers.get("authorization"),
          ip: clientIp(request),
        });
        return Response.json(result.body, { status: result.status });
      },
    },
  },
});
