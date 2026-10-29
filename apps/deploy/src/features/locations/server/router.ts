import { listLocations } from "~/features/locations/server/service";
import { createTRPCRouter, publicProcedure } from "~/platform/trpc";

export const locationsRouter = createTRPCRouter({
  list: publicProcedure.query(() => listLocations()),
});
