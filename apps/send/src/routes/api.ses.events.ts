import { createFileRoute } from "@tanstack/react-router";
import { handleSnsRequest } from "~/features/ses/server/sns";

export const Route = createFileRoute("/api/ses/events")({
  server: {
    handlers: {
      POST: ({ request }) => handleSnsRequest(request),
    },
  },
});
