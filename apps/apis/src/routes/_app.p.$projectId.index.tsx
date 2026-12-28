import { createFileRoute } from "@tanstack/react-router";
import { ProjectOverview } from "~/features/projects/components/ProjectOverview";

export const Route = createFileRoute("/_app/p/$projectId/")({
  component: ProjectOverview,
});
