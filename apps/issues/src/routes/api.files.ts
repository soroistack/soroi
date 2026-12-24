import { createFileRoute } from "@tanstack/react-router";
import { uploadFile } from "~/features/files/server/upload";

export const Route = createFileRoute("/api/files")({
  server: { handlers: { POST: ({ request }) => uploadFile(request) } },
});
