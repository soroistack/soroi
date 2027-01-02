import { createFileRoute } from "@tanstack/react-router";
import { listForAttach } from "~/features/attach/server/attach";

export const Route = createFileRoute("/api/attach")({
  server: { handlers: { GET: ({ request }) => listForAttach(request) } },
});
