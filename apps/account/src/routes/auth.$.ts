import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/platform/auth";
import { lockedHandler } from "~/platform/browser-lock";

const handle = lockedHandler(auth.handler);

export const Route = createFileRoute("/auth/$")({
  server: { handlers: { GET: handle, POST: handle } },
});
