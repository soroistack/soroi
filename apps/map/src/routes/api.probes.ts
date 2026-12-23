import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { addTrackFix } from "~/features/traffic/server/state";

// Speed reports from drivers who turned on "Share my speed" in the phone app.
// `drive` is a random id per drive, never a person: the server cannot tell who sent it.
const probeSchema = z.object({
  drive: z.string().uuid(),
  fixes: z
    .array(
      z.object({
        lng: z.number().min(-180).max(180),
        lat: z.number().min(-90).max(90),
        time: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(120),
});

const PHONE = { kind: "probe" as const, speedFactor: 1 };
const MAX_AGE_MS = 5 * 60_000;

export const Route = createFileRoute("/api/probes")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = probeSchema.safeParse(
          await request.json().catch(() => null),
        );
        if (!parsed.success)
          return Response.json({ error: "Bad probes." }, { status: 400 });
        const now = Date.now();
        for (const fix of parsed.data.fixes) {
          // Old or future fixes would land in the wrong traffic window.
          if (fix.time < now - MAX_AGE_MS || fix.time > now + 60_000) continue;
          addTrackFix(
            `probe:${parsed.data.drive}`,
            { position: [fix.lng, fix.lat], time: fix.time },
            PHONE,
          );
        }
        return new Response(null, { status: 204 });
      },
    },
  },
});
