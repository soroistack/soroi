import { createFileRoute } from "@tanstack/react-router";
import { handleUpload } from "~/features/documents/server/http";

export const Route = createFileRoute("/api/upload")({
  server: { handlers: { PUT: ({ request }) => handleUpload(request) } },
});
