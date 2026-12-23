import { createFileRoute } from "@tanstack/react-router";
import { handleCancelByKey } from "~/features/api/server/api";

export const Route = createFileRoute("/api/emails/cancel")({
  server: {
    handlers: {
      POST: ({ request }) => handleCancelByKey(request),
    },
  },
});
