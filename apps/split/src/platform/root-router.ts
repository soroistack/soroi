import { entriesRouter } from "~/features/entries/server/router";
import { groupsRouter } from "~/features/groups/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  groups: groupsRouter,
  entries: entriesRouter,
});

export type AppRouter = typeof appRouter;
