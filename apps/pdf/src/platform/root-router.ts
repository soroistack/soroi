import { pdfsRouter } from "~/features/pdfs/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  pdfs: pdfsRouter,
});

export type AppRouter = typeof appRouter;
