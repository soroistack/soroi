import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/auth";

export const Route = createFileRoute("/auth/$")({
  server: { handlers: auth.routes },
});
