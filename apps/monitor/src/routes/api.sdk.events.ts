import { createFileRoute } from "@tanstack/react-router";
import {
  CORS_HEADERS,
  handleSdkEvent,
  methodNotAllowed,
} from "~/features/events/server/api";

// The @soroi/sdk package sends here with a Soroi project key instead of a DSN.
export const Route = createFileRoute("/api/sdk/events")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      POST: ({ request }) => handleSdkEvent(request),
      ANY: methodNotAllowed,
    },
  },
});
