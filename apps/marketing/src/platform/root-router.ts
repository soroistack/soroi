import { apiTokensRouter } from "~/features/api-tokens/server/router";
import { postsRouter } from "~/features/posts/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  posts: postsRouter,
  apiTokens: apiTokensRouter,
});

export type AppRouter = typeof appRouter;
