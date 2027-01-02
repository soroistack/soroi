import { Outlet } from "@tanstack/react-router";
import { PublicPageLink } from "~/features/projects/components/PublicPageLink";
import { useProject } from "~/features/projects/components/use-project";
import { ReferenceFrame } from "~/features/reference/components/ReferenceFrame";

export function ProjectLayout() {
  const project = useProject();
  return (
    <ReferenceFrame
      key={project.id}
      base={{ kind: "team", projectId: project.id }}
      outline={project.outline}
      top={<PublicPageLink project={project} />}
    >
      <Outlet />
    </ReferenceFrame>
  );
}
