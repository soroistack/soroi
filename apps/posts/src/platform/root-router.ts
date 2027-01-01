import { languagesRouter } from "~/features/languages/server/router";
import { postTypesRouter } from "~/features/post-types/server/router";
import { postsRouter } from "~/features/posts/server/router";
import { socialRouter } from "~/features/social/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  posts: postsRouter,
  languages: languagesRouter,
  postTypes: postTypesRouter,
  social: socialRouter,
});

export type AppRouter = typeof appRouter;
