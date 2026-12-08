import { createFileRoute } from "@tanstack/react-router";
import { receiveKnown } from "~/features/upload/server/known";

export const Route = createFileRoute("/api/known")({
  server: { handlers: { POST: ({ request }) => receiveKnown(request) } },
});
