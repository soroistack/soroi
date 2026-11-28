import { z } from "zod/v4";
import { stepsSchema } from "~/features/locations/locations";
import {
  addLocation,
  deleteLocation,
  updateLocationSteps,
} from "~/features/locations/server/service";
import { createTRPCRouter, projectProcedure, trpcError } from "~/platform/trpc";

export const locationsRouter = createTRPCRouter({
  add: projectProcedure
    .input(
      z.object({
        key: z.string(),
        url: z.string().max(2000),
        steps: stepsSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await addLocation(ctx.db, {
        projectId: ctx.project.id,
        ...input,
      });
      if (!result.ok) {
        throw trpcError(
          "BAD_REQUEST",
          result.reason === "url"
            ? "Give a full page address, e.g. https://staging.shop.ee/checkout."
            : `Key "${input.key}" does not exist.`,
        );
      }
    }),

  updateSteps: projectProcedure
    .input(z.object({ id: z.uuid(), steps: stepsSchema }))
    .mutation(async ({ ctx, input }) => {
      const updated = await updateLocationSteps(ctx.db, {
        projectId: ctx.project.id,
        ...input,
      });
      if (!updated) throw trpcError("NOT_FOUND", "Place not found.");
    }),

  remove: projectProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const deleted = await deleteLocation(ctx.db, {
        projectId: ctx.project.id,
        id: input.id,
      });
      if (!deleted) throw trpcError("NOT_FOUND", "Place not found.");
    }),
});
