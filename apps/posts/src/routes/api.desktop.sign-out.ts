import { createFileRoute } from "@tanstack/react-router";
import { signOutApp } from "~/features/desktop/sign-out";

export const Route = createFileRoute("/api/desktop/sign-out")({
  server: { handlers: { POST: ({ request }) => signOutApp(request) } },
});
