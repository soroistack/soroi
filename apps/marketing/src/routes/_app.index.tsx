import { createFileRoute } from "@tanstack/react-router";
import { PostsPage } from "~/features/posts/components/PostsPage";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(context.trpc.posts.list.queryOptions()),
  head: () => ({ meta: [{ title: "Posts · Soroi Marketing" }] }),
  component: PostsPage,
});
