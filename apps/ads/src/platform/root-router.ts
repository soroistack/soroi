import { accountsRouter } from "~/features/accounts/server/router";
import { budgetRouter } from "~/features/budget/server/router";
import { campaignsRouter } from "~/features/campaigns/server/router";
import { changesRouter } from "~/features/changes/server/router";
import { postsRouter } from "~/features/posts-link/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  accounts: accountsRouter,
  budget: budgetRouter,
  campaigns: campaignsRouter,
  changes: changesRouter,
  posts: postsRouter,
});

export type AppRouter = typeof appRouter;
