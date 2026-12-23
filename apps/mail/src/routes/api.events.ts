import { createFileRoute } from "@tanstack/react-router";
import { handleLiveRequest } from "~/features/live/server/live-stream";

export const Route = createFileRoute("/api/events")({
  server: {
    handlers: {
      GET: ({ request }) => handleLiveRequest(request),
    },
  },
});
