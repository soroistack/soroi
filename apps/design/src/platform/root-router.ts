import { prototypesRouter } from "~/features/prototypes/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  prototypes: prototypesRouter,
});

export type AppRouter = typeof appRouter;
