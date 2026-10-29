import { createFileRoute, notFound } from "@tanstack/react-router";
import { AddProjectForm } from "~/features/admin/components/AddProjectForm";

export const Route = createFileRoute("/_app/admin/projects/new")({
  beforeLoad: ({ context }) => {
    if (!context.operatorAccess.can["projects.manage"]) throw notFound();
  },
  component: AddProjectForm,
});
