import { activityRouter } from "~/features/activity/server/router";
import { entriesRouter } from "~/features/entries/server/router";
import { groupsRouter } from "~/features/groups/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  groups: groupsRouter,
  entries: entriesRouter,
  activity: activityRouter,
});

export type AppRouter = typeof appRouter;
