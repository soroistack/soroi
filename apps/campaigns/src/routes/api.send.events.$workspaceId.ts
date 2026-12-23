import { createFileRoute } from "@tanstack/react-router";
import { handleSendEvent } from "~/features/sending/server/send-events";

export const Route = createFileRoute("/api/send/events/$workspaceId")({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        handleSendEvent(request, params.workspaceId),
    },
  },
});
