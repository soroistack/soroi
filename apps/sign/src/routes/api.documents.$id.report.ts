import { createFileRoute } from "@tanstack/react-router";
import { handleDownload } from "~/features/documents/server/http";

export const Route = createFileRoute("/api/documents/$id/report")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        handleDownload(request, params.id, "report"),
    },
  },
});
