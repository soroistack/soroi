import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { moveCursor } from "~/features/live/server/presence";

const coordinate = z.number().finite().min(-1e6).max(1e6).nullable();
const body = z.object({
  session: z.string().max(32),
  key: z.string().max(64),
  x: coordinate,
  y: coordinate,
});

// Cursor moves of one tab. The session key from the event stream is the only check: no database.
export const Route = createFileRoute("/api/live/$prototypeId/cursor")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = body.safeParse(await request.json().catch(() => null));
        if (!parsed.success || !moveCursor(parsed.data))
          return new Response(null, { status: 404 });
        return new Response(null, { status: 204 });
      },
    },
  },
});
