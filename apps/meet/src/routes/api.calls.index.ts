import { createFileRoute } from "@tanstack/react-router";
import { handleCreateCall } from "~/features/calls/server/http";

export const Route = createFileRoute("/api/calls/")({
  server: {
    handlers: {
      POST: ({ request }) => handleCreateCall(request),
    },
  },
});
