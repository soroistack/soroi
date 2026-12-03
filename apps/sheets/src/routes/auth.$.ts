import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/platform/auth";

export const Route = createFileRoute("/auth/$")({
  server: { handlers: auth.routes },
});
