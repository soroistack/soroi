import { createFileRoute } from "@tanstack/react-router";
import { copyFromFiles, listFromFiles } from "~/features/files/server/upload";

export const Route = createFileRoute("/api/from-files")({
  server: {
    handlers: {
      GET: ({ request }) => listFromFiles(request),
      POST: ({ request }) => copyFromFiles(request),
    },
  },
});
