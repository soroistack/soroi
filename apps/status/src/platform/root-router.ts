import { incidentsRouter } from "~/features/incidents/server/router";
import { monitorsRouter } from "~/features/monitors/server/router";
import { pagesRouter } from "~/features/pages/server/router";
import { publicRouter } from "~/features/public/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  monitors: monitorsRouter,
  incidents: incidentsRouter,
  pages: pagesRouter,
  public: publicRouter,
});

export type AppRouter = typeof appRouter;
