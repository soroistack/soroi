import { createFileRoute } from "@tanstack/react-router";
import { liveHealth } from "~/platform/live-health";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const result = await liveHealth();
        return Response.json(result.body, {
          status: result.status,
          headers: { "cache-control": "no-store" },
        });
      },
    },
  },
});
