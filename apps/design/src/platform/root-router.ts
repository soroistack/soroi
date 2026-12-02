import { designRouter } from "~/features/design/server/router";
import { projectsRouter } from "~/features/projects/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  projects: projectsRouter,
  design: designRouter,
});

export type AppRouter = typeof appRouter;
