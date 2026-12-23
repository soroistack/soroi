import { createFileRoute } from "@tanstack/react-router";
import { getPhoneQuestion } from "~/features/mobile/server/handlers";

export const Route = createFileRoute("/api/mobile/question")({
  server: { handlers: { GET: ({ request }) => getPhoneQuestion(request) } },
});
