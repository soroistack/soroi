import { createFileRoute } from "@tanstack/react-router";
import {
  handleOverlayPreflight,
  handleOverlaySave,
} from "~/features/overlay/server/api";

export const Route = createFileRoute("/api/overlay/save")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => handleOverlayPreflight(request),
      POST: ({ request }) => handleOverlaySave(request),
    },
  },
});
