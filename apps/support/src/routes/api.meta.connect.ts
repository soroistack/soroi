import { createFileRoute } from "@tanstack/react-router";
import { startLogin } from "~/features/channels/server/login";

export const Route = createFileRoute("/api/meta/connect")({
  server: {
    handlers: {
      GET: ({ request }) => startLogin(request),
    },
  },
});
