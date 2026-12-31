import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useProject } from "~/features/projects/components/use-project";
import { GuideArticle } from "~/features/reference/components/GuideArticle";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$projectId/guides/$flowId");

export function ProjectGuide() {
  const { projectId, flowId } = route.useParams();
  const project = useProject();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.projects.flow.queryOptions({ id: projectId, flowId }),
  );
  return (
    <GuideArticle
      base={{ kind: "team", projectId }}
      outline={project.outline}
      flow={data.flow}
      endpoints={data.endpoints}
    />
  );
}
