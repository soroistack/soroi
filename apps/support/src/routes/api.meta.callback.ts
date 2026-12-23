import { createFileRoute } from "@tanstack/react-router";
import { finishLogin } from "~/features/channels/server/login";

export const Route = createFileRoute("/api/meta/callback")({
  server: {
    handlers: {
      GET: ({ request }) => finishLogin(request),
    },
  },
});
