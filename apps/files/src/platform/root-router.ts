import { nodesRouter } from "~/features/nodes/server/router";
import { sharesRouter } from "~/features/shares/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  nodes: nodesRouter,
  shares: sharesRouter,
});

export type AppRouter = typeof appRouter;
