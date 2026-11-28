import { peopleRouter } from "~/features/people/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  people: peopleRouter,
});

export type AppRouter = typeof appRouter;
