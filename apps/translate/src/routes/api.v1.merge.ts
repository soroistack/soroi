import { createFileRoute } from "@tanstack/react-router";
import { handleMerge } from "~/features/sync/server/api";

export const Route = createFileRoute("/api/v1/merge")({
  server: {
    handlers: {
      POST: ({ request }) => handleMerge(request),
    },
  },
});
