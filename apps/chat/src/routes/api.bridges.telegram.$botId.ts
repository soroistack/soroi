import { createFileRoute } from "@tanstack/react-router";
import { receiveTelegram } from "~/features/bridges/server/telegram";

export const Route = createFileRoute("/api/bridges/telegram/$botId")({
  server: {
    handlers: {
      POST: ({ request, params }) => receiveTelegram(request, params.botId),
    },
  },
});
