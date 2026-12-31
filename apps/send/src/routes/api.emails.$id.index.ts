import { createFileRoute } from "@tanstack/react-router";
import { handleGet } from "~/features/api/server/api";

export const Route = createFileRoute("/api/emails/$id/")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleGet(request, params.id),
    },
  },
});
