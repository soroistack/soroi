import { createFileRoute } from "@tanstack/react-router";
import { receiveUpload } from "~/features/media/server/upload";

export const Route = createFileRoute("/api/upload")({
  server: { handlers: { POST: ({ request }) => receiveUpload(request) } },
});
