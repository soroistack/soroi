import { createFileRoute } from "@tanstack/react-router";
import { handleCancel } from "~/features/api/server/api";

export const Route = createFileRoute("/api/emails/$id/cancel")({
  server: {
    handlers: {
      POST: ({ request, params }) => handleCancel(request, params.id),
    },
  },
});
