import { createFileRoute } from "@tanstack/react-router";
import { handleExport } from "~/features/sync/server/api";

export const Route = createFileRoute("/api/v1/export")({
  server: {
    handlers: {
      GET: ({ request }) => handleExport(request),
    },
  },
});
