import { createFileRoute } from "@tanstack/react-router";
import { postSocial } from "~/features/social-api/server/social-api";

export const Route = createFileRoute("/api/social/$action")({
  server: {
    handlers: {
      POST: ({ request, params }) => postSocial(request, params.action),
    },
  },
});
