import { createFileRoute } from "@tanstack/react-router";
import { handleGetReceived } from "~/features/api/server/api";

export const Route = createFileRoute("/api/emails/receiving/$id/")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleGetReceived(request, params.id),
    },
  },
});
