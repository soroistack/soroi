import { createFileRoute } from "@tanstack/react-router";
import { ProjectsPage } from "~/features/projects/components/ProjectsPage";

export const Route = createFileRoute("/_app/projects")({
  head: () => ({ meta: [{ title: "Projects · Soroi Time" }] }),
  component: ProjectsPage,
});
