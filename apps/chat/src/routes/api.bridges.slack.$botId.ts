import { createFileRoute } from "@tanstack/react-router";
import { receiveSlack } from "~/features/bridges/server/slack";

export const Route = createFileRoute("/api/bridges/slack/$botId")({
  server: {
    handlers: {
      POST: ({ request, params }) => receiveSlack(request, params.botId),
    },
  },
});
