import { createFileRoute } from "@tanstack/react-router";
import {
  CORS_HEADERS,
  handleFeedback,
} from "~/features/feedback/server/intake";

// Feedback.send of the @soroi/sdk package, and the "Send feedback" dialog of the Soroi apps.
export const Route = createFileRoute("/api/sdk/feedback")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      POST: ({ request }) => handleFeedback(request),
    },
  },
});
