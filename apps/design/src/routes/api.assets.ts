import { createFileRoute } from "@tanstack/react-router";
import { uploadAsset } from "~/features/assets/server/assets-api";

export const Route = createFileRoute("/api/assets")({
  server: { handlers: { POST: ({ request }) => uploadAsset(request) } },
});
