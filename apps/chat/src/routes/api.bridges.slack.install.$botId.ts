import { createFileRoute } from "@tanstack/react-router";
import { installSlack } from "~/features/bridges/server/slack";

export const Route = createFileRoute("/api/bridges/slack/install/$botId")({
  server: {
    handlers: {
      GET: ({ params }) => installSlack(params.botId),
    },
  },
});
