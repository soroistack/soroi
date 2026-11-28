import { createFileRoute } from "@tanstack/react-router";
import {
  handleOverlayPreflight,
  handleOverlayTexts,
} from "~/features/overlay/server/api";

export const Route = createFileRoute("/api/overlay/texts")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => handleOverlayPreflight(request),
      GET: ({ request }) => handleOverlayTexts(request),
    },
  },
});
