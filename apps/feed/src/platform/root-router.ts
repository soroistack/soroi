import { groupsRouter } from "~/features/groups/server/router";
import { linksRouter } from "~/features/links/server/router";
import { postsRouter } from "~/features/posts/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  groups: groupsRouter,
  posts: postsRouter,
  links: linksRouter,
});

export type AppRouter = typeof appRouter;
