import { createFileRoute } from "@tanstack/react-router";
import { postStop } from "~/features/timer-api/server/timer-api";

export const Route = createFileRoute("/api/timer/stop")({
  server: { handlers: { POST: ({ request }) => postStop(request) } },
});
