import { createFileRoute } from "@tanstack/react-router";
import { postFix } from "~/features/timer-api/server/timer-api";

export const Route = createFileRoute("/api/timer/fix")({
  server: { handlers: { POST: ({ request }) => postFix(request) } },
});
