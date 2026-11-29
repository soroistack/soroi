import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/features/accounts/server/auth";

export const Route = createFileRoute("/auth/$")({
  server: { handlers: auth.routes },
});
