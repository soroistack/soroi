import { createFileRoute } from "@tanstack/react-router";
import {
  CORS_HEADERS,
  handleSdkReport,
  methodNotAllowed,
} from "~/features/events/server/api";

// The @soroi/sdk package sends here with a Soroi project key instead of a DSN.
export const Route = createFileRoute("/api/sdk/reports")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      POST: ({ request }) => handleSdkReport(request),
      ANY: methodNotAllowed,
    },
  },
});
