import { documentsRouter } from "~/features/documents/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  documents: documentsRouter,
});

export type AppRouter = typeof appRouter;
