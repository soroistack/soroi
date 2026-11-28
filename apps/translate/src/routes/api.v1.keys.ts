import { createFileRoute } from "@tanstack/react-router";
import { handleUpsert } from "~/features/sync/server/api";

export const Route = createFileRoute("/api/v1/keys")({
  server: {
    handlers: {
      POST: ({ request }) => handleUpsert(request),
    },
  },
});
