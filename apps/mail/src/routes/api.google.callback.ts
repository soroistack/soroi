import { createFileRoute } from "@tanstack/react-router";
import { finishGoogle } from "~/features/google/server/oauth";

export const Route = createFileRoute("/api/google/callback")({
  server: {
    handlers: {
      GET: ({ request }) => finishGoogle(request),
    },
  },
});
