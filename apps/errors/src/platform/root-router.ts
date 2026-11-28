import { docsRouter } from "~/features/docs/server/router";
import { issuesRouter } from "~/features/issues/server/router";
import { projectsRouter } from "~/features/projects/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  projects: projectsRouter,
  issues: issuesRouter,
  docs: docsRouter,
});

export type AppRouter = typeof appRouter;
