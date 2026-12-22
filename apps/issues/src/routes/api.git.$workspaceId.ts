import { createFileRoute } from "@tanstack/react-router";
import { handleGitWebhook } from "~/features/git/server/service";

export const Route = createFileRoute("/api/git/$workspaceId")({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        handleGitWebhook(request, params.workspaceId),
    },
  },
});
