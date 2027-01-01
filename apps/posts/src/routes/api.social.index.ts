import { createFileRoute } from "@tanstack/react-router";
import { getSocial } from "~/features/social-api/server/social-api";

export const Route = createFileRoute("/api/social/")({
  server: { handlers: { GET: ({ request }) => getSocial(request) } },
});
