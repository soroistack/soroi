import { createFileRoute } from "@tanstack/react-router";
import { NewPostPage } from "~/features/posts/components/NewPostPage";

export const Route = createFileRoute("/_app/new")({
  head: () => ({ meta: [{ title: "New post · Soroi Marketing" }] }),
  component: NewPostPage,
});
