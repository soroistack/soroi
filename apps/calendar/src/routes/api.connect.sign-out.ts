import { createFileRoute } from "@tanstack/react-router";
import { signOutApp } from "~/features/connect/sign-out";

export const Route = createFileRoute("/api/connect/sign-out")({
  server: { handlers: { POST: ({ request }) => signOutApp(request) } },
});
