import { z } from "zod/v4";
import {
  suggestMeetings,
  suggestPlaces,
} from "~/features/places/server/suggest";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

export const placesRouter = createTRPCRouter({
  // What the Place field offers while the person types: Soroi Meet meetings and Soroi Map places.
  suggest: personProcedure
    .input(z.object({ query: z.string().max(200) }))
    .query(async ({ ctx, input }) => {
      const [meetings, places] = await Promise.all([
        suggestMeetings(ctx.db, ctx.actor.userId, input.query),
        suggestPlaces(input.query),
      ]);
      return { meetings, places };
    }),
});
