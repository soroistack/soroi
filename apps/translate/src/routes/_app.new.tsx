import { createFileRoute } from "@tanstack/react-router";
import { NewProjectForm } from "~/features/projects/components/NewProjectForm";

export const Route = createFileRoute("/_app/new")({
  head: () => ({ meta: [{ title: "New project · Soroi Translate" }] }),
  component: NewProjectForm,
});
