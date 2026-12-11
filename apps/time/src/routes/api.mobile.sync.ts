import { createFileRoute } from "@tanstack/react-router";
import { postSync } from "~/features/mobile/server/handlers";

export const Route = createFileRoute("/api/mobile/sync")({
  server: { handlers: { POST: ({ request }) => postSync(request) } },
});
