import { createFileRoute } from "@tanstack/react-router";
import { handleSend } from "~/features/api/server/api";

export const Route = createFileRoute("/api/emails/")({
  server: {
    handlers: {
      POST: ({ request }) => handleSend(request),
    },
  },
});
