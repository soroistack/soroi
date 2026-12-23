import { createFileRoute } from "@tanstack/react-router";
import { getTimer } from "~/features/timer-api/server/timer-api";

export const Route = createFileRoute("/api/timer")({
  server: { handlers: { GET: ({ request }) => getTimer(request) } },
});
