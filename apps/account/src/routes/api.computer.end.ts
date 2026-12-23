import { createFileRoute } from "@tanstack/react-router";
import { handleEnd } from "~/features/mcp/server/computer-api";

export const Route = createFileRoute("/api/computer/end")({
  server: { handlers: { POST: ({ request }) => handleEnd(request) } },
});
