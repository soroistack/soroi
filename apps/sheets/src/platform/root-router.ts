import { workbooksRouter } from "~/features/workbooks/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  workbooks: workbooksRouter,
});

export type AppRouter = typeof appRouter;
