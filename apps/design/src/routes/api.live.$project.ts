import { createFileRoute } from "@tanstack/react-router";
import { handleLiveRequest } from "~/features/live/server/live-stream";

export const Route = createFileRoute("/api/live/$project")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleLiveRequest(request, params.project),
    },
  },
});
