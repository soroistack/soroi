import { createFileRoute } from "@tanstack/react-router";
import { uploadDraftFile } from "~/features/compose/server/upload";

export const Route = createFileRoute("/api/draft-file")({
  server: {
    handlers: {
      PUT: ({ request }) => uploadDraftFile(request),
    },
  },
});
