import { createFileRoute } from "@tanstack/react-router";
import {
  handleOverlayPreflight,
  handleOverlaySeen,
} from "~/features/overlay/server/api";

export const Route = createFileRoute("/api/overlay/seen")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => handleOverlayPreflight(request),
      POST: ({ request }) => handleOverlaySeen(request),
    },
  },
});
