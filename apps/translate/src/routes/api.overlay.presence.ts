import { createFileRoute } from "@tanstack/react-router";
import {
  handleOverlayPreflight,
  handleOverlayPresence,
} from "~/features/overlay/server/api";

export const Route = createFileRoute("/api/overlay/presence")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => handleOverlayPreflight(request),
      POST: ({ request }) => handleOverlayPresence(request),
    },
  },
});
