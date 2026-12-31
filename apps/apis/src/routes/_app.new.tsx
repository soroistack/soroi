import { createFileRoute } from "@tanstack/react-router";
import { NewProjectPage } from "~/features/projects/components/NewProjectPage";

export const Route = createFileRoute("/_app/new")({
  head: () => ({ meta: [{ title: "Add an API · Soroi APIs" }] }),
  component: NewProjectPage,
});
