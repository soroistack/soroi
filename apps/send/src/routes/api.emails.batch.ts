import { createFileRoute } from "@tanstack/react-router";
import { handleBatch } from "~/features/api/server/api";

export const Route = createFileRoute("/api/emails/batch")({
  server: {
    handlers: {
      POST: ({ request }) => handleBatch(request),
    },
  },
});
