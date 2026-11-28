import { createFileRoute } from "@tanstack/react-router";
import { handlePublishDrafts } from "~/features/sync/server/api";

export const Route = createFileRoute("/api/v1/publish-drafts")({
  server: {
    handlers: {
      POST: ({ request }) => handlePublishDrafts(request),
    },
  },
});
