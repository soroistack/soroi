import { createFileRoute } from "@tanstack/react-router";
import { postStart } from "~/features/timer-api/server/timer-api";

export const Route = createFileRoute("/api/timer/start")({
  server: { handlers: { POST: ({ request }) => postStart(request) } },
});
