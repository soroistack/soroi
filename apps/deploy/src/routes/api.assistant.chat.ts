import { createFileRoute } from "@tanstack/react-router";
import { handleChatRequest } from "~/features/assistant/server/chat-handler";

export const Route = createFileRoute("/api/assistant/chat")({
  server: {
    handlers: { POST: ({ request }) => handleChatRequest(request) },
  },
});
