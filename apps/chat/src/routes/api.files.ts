import { createFileRoute } from "@tanstack/react-router";
import { receiveUpload } from "~/features/files/server/upload";

export const Route = createFileRoute("/api/files")({
  server: {
    handlers: {
      POST: ({ request }) => receiveUpload(request),
    },
  },
});
