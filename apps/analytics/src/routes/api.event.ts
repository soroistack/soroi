import { createFileRoute } from "@tanstack/react-router";
import { eventBody } from "~/features/ingest/ingest";
import { recordEvent } from "~/features/ingest/server/service";

// Any site may send events. The beacon is text/plain, so browsers send it without a preflight.
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

const MAX_BODY_BYTES = 32 * 1024;

async function readCapped(request: Request, max: number) {
  if (Number(request.headers.get("content-length")) > max) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString("utf8");
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

export const Route = createFileRoute("/api/event")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const text = await readCapped(request, MAX_BODY_BYTES);
        if (text === null) {
          return new Response("Too large", { status: 413, headers: cors });
        }
        let json: unknown;
        try {
          json = JSON.parse(text);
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
