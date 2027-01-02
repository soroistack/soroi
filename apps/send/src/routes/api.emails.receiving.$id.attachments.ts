import { createFileRoute } from "@tanstack/react-router";
import { handleGetReceivedAttachments } from "~/features/api/server/api";

export const Route = createFileRoute("/api/emails/receiving/$id/attachments")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        handleGetReceivedAttachments(request, params.id),
    },
  },
});
