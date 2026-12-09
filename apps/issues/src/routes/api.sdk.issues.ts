import { createFileRoute } from "@tanstack/react-router";
import { handleSdkIssue } from "~/features/issues/server/sdk";

export const Route = createFileRoute("/api/sdk/issues")({
  server: { handlers: { POST: ({ request }) => handleSdkIssue(request) } },
});
