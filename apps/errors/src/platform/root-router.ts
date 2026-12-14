import { docsRouter } from "~/features/docs/server/router";
import { incidentsRouter } from "~/features/incidents/server/router";
import { issuesRouter } from "~/features/issues/server/router";
import { monitorsRouter } from "~/features/monitors/server/router";
import { pagesRouter } from "~/features/pages/server/router";
import { projectsRouter } from "~/features/projects/server/router";
import { publicRouter } from "~/features/public/server/router";
import { reportsRouter } from "~/features/reports/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  projects: projectsRouter,
  issues: issuesRouter,
  reports: reportsRouter,
  docs: docsRouter,
  monitors: monitorsRouter,
  incidents: incidentsRouter,
  pages: pagesRouter,
  public: publicRouter,
});

export type AppRouter = typeof appRouter;
