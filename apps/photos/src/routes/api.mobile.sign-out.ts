import { createFileRoute } from "@tanstack/react-router";
import { signOutApp } from "~/features/mobile/sign-out";

export const Route = createFileRoute("/api/mobile/sign-out")({
  server: { handlers: { POST: ({ request }) => signOutApp(request) } },
});
