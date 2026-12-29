import { accountsRouter } from "~/features/accounts/server/router";
import { budgetRouter } from "~/features/budget/server/router";
import { calendarRouter } from "~/features/calendar/server/router";
import { campaignsRouter } from "~/features/campaigns/server/router";
import { changesRouter } from "~/features/changes/server/router";
import { pagesRouter } from "~/features/pages/server/router";
import { postsRouter } from "~/features/posts-link/server/router";
import { socialRouter } from "~/features/social/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  accounts: accountsRouter,
  budget: budgetRouter,
  calendar: calendarRouter,
  campaigns: campaignsRouter,
  changes: changesRouter,
  pages: pagesRouter,
  posts: postsRouter,
  social: socialRouter,
});

export type AppRouter = typeof appRouter;
