import { createFileRoute } from "@tanstack/react-router";
import { handleNext } from "~/features/mcp/server/computer-api";

export const Route = createFileRoute("/api/computer/next")({
  server: { handlers: { POST: ({ request }) => handleNext(request) } },
});
