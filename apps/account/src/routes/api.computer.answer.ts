import { createFileRoute } from "@tanstack/react-router";
import { handleAnswer } from "~/features/mcp/server/computer-api";

export const Route = createFileRoute("/api/computer/answer")({
  server: { handlers: { POST: ({ request }) => handleAnswer(request) } },
});
