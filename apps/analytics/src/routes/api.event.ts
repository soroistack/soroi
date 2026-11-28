import { createFileRoute } from "@tanstack/react-router";
import { eventBody } from "~/features/ingest/ingest";
import { recordEvent } from "~/features/ingest/server/service";

// Any site may send events. The beacon is text/plain, so browsers send it without a preflight.
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

export const Route = createFileRoute("/api/event")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        let json: unknown;
        try {
          json = JSON.parse(await request.text());
        } catch {
          return new Response("Bad body", { status: 400, headers: cors });
        }
        const body = eventBody.safeParse(json);
        if (!body.success) {
          return new Response("Bad event", { status: 400, headers: cors });
        }
        const result = await recordEvent(body.data, request.headers);
        // Dropped events still get 202, so a blocked bot learns nothing.
        return new Response(result.ok ? "ok" : result.reason, {
          status: 202,
          headers: cors,
        });
      },
    },
  },
});
