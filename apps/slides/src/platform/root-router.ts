import { decksRouter } from "~/features/decks/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  decks: decksRouter,
});

export type AppRouter = typeof appRouter;
