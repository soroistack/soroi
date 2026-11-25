import { sitesRouter } from "~/features/sites/server/router";
import { statsRouter } from "~/features/stats/server/router";
import { createTRPCRouter } from "~/platform/trpc";

// Merges the feature routers. Nothing else belongs here.
export const appRouter = createTRPCRouter({
  sites: sitesRouter,
  stats: statsRouter,
});

export type AppRouter = typeof appRouter;
