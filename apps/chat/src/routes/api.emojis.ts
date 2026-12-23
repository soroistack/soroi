import { createFileRoute } from "@tanstack/react-router";
import { receiveEmoji } from "~/features/emojis/server/http";

export const Route = createFileRoute("/api/emojis")({
  server: {
    handlers: {
      POST: ({ request }) => receiveEmoji(request),
    },
  },
});
