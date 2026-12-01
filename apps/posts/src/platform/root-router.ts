import { apiTokensRouter } from "~/features/api-tokens/server/router";
import { languagesRouter } from "~/features/languages/server/router";
import { postsRouter } from "~/features/posts/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  posts: postsRouter,
  languages: languagesRouter,
  apiTokens: apiTokensRouter,
});

export type AppRouter = typeof appRouter;
