import { createFileRoute } from "@tanstack/react-router";
import { receiveIncoming } from "~/features/webhooks/server/incoming";

export const Route = createFileRoute("/api/hooks/$secret")({
  server: {
    handlers: {
      POST: ({ request, params }) => receiveIncoming(request, params.secret),
    },
  },
});
