import { createFileRoute } from "@tanstack/react-router";
import { startGoogle } from "~/features/google/server/oauth";

export const Route = createFileRoute("/api/google/connect")({
  server: {
    handlers: {
      GET: ({ request }) => startGoogle(request),
    },
  },
});
