import { activityRouter } from "~/features/activity/server/router";
import { entriesRouter } from "~/features/entries/server/router";
import { groupsRouter } from "~/features/groups/server/router";
import { invitesRouter } from "~/features/invites/server/router";
import { paymentsRouter } from "~/features/payments/server/router";
import { syncRouter } from "~/features/sync/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  groups: groupsRouter,
  invites: invitesRouter,
  entries: entriesRouter,
  activity: activityRouter,
  payments: paymentsRouter,
  sync: syncRouter,
});

export type AppRouter = typeof appRouter;
