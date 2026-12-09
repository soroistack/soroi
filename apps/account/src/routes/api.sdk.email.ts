import { createFileRoute } from "@tanstack/react-router";
import { handleSdkEmail } from "~/features/keys/server/email";

// The soroi SDK's email product. Server code only: there are no CORS headers, so browsers cannot call it.
export const Route = createFileRoute("/api/sdk/email")({
  server: { handlers: { POST: ({ request }) => handleSdkEmail(request) } },
});
