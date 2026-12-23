import { createFileRoute } from "@tanstack/react-router";
import { postSignOut } from "~/features/mobile/server/handlers";

export const Route = createFileRoute("/api/mobile/signout")({
  server: { handlers: { POST: ({ request }) => postSignOut(request) } },
});
