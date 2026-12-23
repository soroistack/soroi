import { createFileRoute } from "@tanstack/react-router";
import { uploadPart } from "~/features/imports/server/upload";

export const Route = createFileRoute("/api/import-part")({
  server: {
    handlers: {
      PUT: ({ request }) => uploadPart(request),
    },
  },
});
