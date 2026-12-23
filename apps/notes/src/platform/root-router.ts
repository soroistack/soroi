import { accessRouter } from "~/features/access/server/router";
import { pagesRouter } from "~/features/pages/server/router";
import { tasksRouter } from "~/features/tasks/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  access: accessRouter,
  pages: pagesRouter,
  tasks: tasksRouter,
});

export type AppRouter = typeof appRouter;
