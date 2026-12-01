import { createFileRoute } from "@tanstack/react-router";
import { NewPostPage } from "~/features/posts/components/NewPostPage";

export const Route = createFileRoute("/_app/new")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.languages.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "New post · Soroi Marketing" }] }),
  component: NewPostPage,
});
