import { createFileRoute } from "@tanstack/react-router";
import {
  CORS_HEADERS,
  handleReport,
  methodNotAllowed,
} from "~/features/events/server/api";

export const Route = createFileRoute("/api/$project/reports")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      POST: ({ request, params }) => handleReport(request, params.project),
      ANY: methodNotAllowed,
    },
  },
});
