import { locationsRouter } from "~/features/locations/server/router";
import { createTRPCRouter } from "~/platform/trpc";

// Merges the feature routers. Nothing else belongs here.
export const appRouter = createTRPCRouter({
  locations: locationsRouter,
});

export type AppRouter = typeof appRouter;
