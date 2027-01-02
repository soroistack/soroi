import { createFileRoute } from "@tanstack/react-router";
import { openForAttach } from "~/features/attach/server/attach";

export const Route = createFileRoute("/api/attach_/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => openForAttach(request, params.id),
    },
  },
});
