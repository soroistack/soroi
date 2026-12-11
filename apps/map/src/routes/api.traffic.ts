import { createFileRoute } from "@tanstack/react-router";
import {
  feedStatus,
  flowSegments,
  roadEvents,
} from "~/features/traffic/server/state";

// The live traffic layer: slow road pieces and road events. Changes every few seconds.
export const Route = createFileRoute("/api/traffic")({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          { flow: flowSegments(), events: roadEvents(), feeds: feedStatus() },
          { headers: { "cache-control": "public, max-age=10" } },
        ),
    },
  },
});
