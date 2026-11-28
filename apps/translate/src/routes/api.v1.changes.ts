import { createFileRoute } from "@tanstack/react-router";
import { handleChanges } from "~/features/sync/server/api";

export const Route = createFileRoute("/api/v1/changes")({
  server: {
    handlers: {
      GET: ({ request }) => handleChanges(request),
    },
  },
});
