import { createFileRoute } from "@tanstack/react-router";
import { finishSlack } from "~/features/bridges/server/slack";

export const Route = createFileRoute("/api/bridges/slack/oauth")({
  server: {
    handlers: {
      GET: ({ request }) => finishSlack(request),
    },
  },
});
