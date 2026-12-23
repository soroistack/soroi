import { createFileRoute } from "@tanstack/react-router";
import {
  confirmWebhook,
  handleMetaWebhook,
} from "~/features/channels/server/webhook";

export const Route = createFileRoute("/api/meta/webhook")({
  server: {
    handlers: {
      GET: ({ request }) => confirmWebhook(request),
      POST: ({ request }) => handleMetaWebhook(request),
    },
  },
});
