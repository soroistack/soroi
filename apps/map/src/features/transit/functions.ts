import type { TransitResult } from "~/features/transit/trip";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { lngLat } from "~/features/routing/route-query";
import { planRoutes } from "~/features/routing/server/plan";
import { NoTrip, planTransit } from "~/features/transit/server/plan-transit";
import { currentTimetable } from "~/features/transit/server/timetable-store";

const querySchema = z.object({
  from: lngLat,
  to: lngLat,
  departAt: z.iso.datetime({ offset: true }).optional(),
  arriveBy: z.iso.datetime({ offset: true }).optional(),
});

export const transitFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => querySchema.parse(data))
  .handler(async ({ data }): Promise<TransitResult> => {
    try {
      const trips = await planTransit(
        await currentTimetable(),
        data,
        async (from, to) => {
          const [route] = await planRoutes({
            points: [from, to],
            mode: "foot",
            alternatives: false,
          });
          return {
            metres: route!.distance,
            seconds: route!.duration,
            line: route!.coordinates,
          };
        },
      );
      return { trips, error: null };
    } catch (error) {
      if (error instanceof NoTrip) return { trips: [], error: error.message };
      console.error("Transit planning failed", error);
      return {
        trips: [],
        error: "Public transport is offline. Try again in a minute.",
      };
    }
  });
