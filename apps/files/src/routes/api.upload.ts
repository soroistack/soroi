import { createFileRoute } from "@tanstack/react-router";
import { handleUpload } from "~/features/uploads/server/upload-handler";

export const Route = createFileRoute("/api/upload")({
  server: { handlers: { PUT: ({ request }) => handleUpload(request) } },
});
