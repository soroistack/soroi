import { listPosts } from "~/features/posts-link/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const postsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listPosts(ctx.db, ctx.workspace.id)),
});
