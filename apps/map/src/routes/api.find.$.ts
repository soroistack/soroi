import { createFileRoute } from "@tanstack/react-router";
import { handleFind } from "~/features/find/server/api";

export const Route = createFileRoute("/api/find/$")({
  server: {
    handlers: {
      GET: ({ request }) => handleFind(request),
      POST: ({ request }) => handleFind(request),
    },
  },
});
