import { createFileRoute } from "@tanstack/react-router";
import { handleInboundWebhook } from "~/features/email/server/inbound";

export const Route = createFileRoute("/api/email/inbound")({
  server: {
    handlers: {
      POST: ({ request }) => handleInboundWebhook(request),
    },
  },
});
