import { projectsRouter } from "~/features/projects/server/router";
import { publicRouter } from "~/features/publishing/server/public-router";
import { publishingRouter } from "~/features/publishing/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  projects: projectsRouter,
  publishing: publishingRouter,
  public: publicRouter,
});

export type AppRouter = typeof appRouter;
