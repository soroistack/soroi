import { pagesRouter } from "~/features/pages/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  pages: pagesRouter,
});

export type AppRouter = typeof appRouter;
