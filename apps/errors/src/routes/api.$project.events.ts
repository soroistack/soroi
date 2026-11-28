import { createFileRoute } from "@tanstack/react-router";
import { CORS_HEADERS, handleEvent } from "~/features/events/server/api";

export const Route = createFileRoute("/api/$project/events")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      POST: ({ request, params }) => handleEvent(request, params.project),
    },
  },
});
