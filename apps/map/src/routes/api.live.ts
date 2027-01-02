import { createFileRoute } from "@tanstack/react-router";
import { currentBuses, flowSegments } from "~/features/traffic/server/state";

export const Route = createFileRoute("/api/live")({
  server: {
    handlers: {
      GET: () => {
        const body = new Blob([
          JSON.stringify({
            flow: flowSegments().map(({ line, level }) => ({ line, level })),
            buses: currentBuses(),
          }),
        ]);
        return new Response(
          body.stream().pipeThrough(new CompressionStream("gzip")),
          {
            headers: {
              "content-type": "application/json",
              "content-encoding": "gzip",
              "cache-control": "public, max-age=5",
            },
          },
        );
      },
    },
  },
});
