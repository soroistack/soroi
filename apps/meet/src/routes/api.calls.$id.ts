import { createFileRoute } from "@tanstack/react-router";
import { handleCallPeople } from "~/features/calls/server/http";

export const Route = createFileRoute("/api/calls/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleCallPeople(request, params.id),
    },
  },
});
