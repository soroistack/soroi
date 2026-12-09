import { keysRouter } from "~/features/keys/server/router";
import { peopleRouter } from "~/features/people/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  keys: keysRouter,
  people: peopleRouter,
});

export type AppRouter = typeof appRouter;
