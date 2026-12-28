import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useProject } from "~/features/projects/components/use-project";
import { EndpointArticle } from "~/features/reference/components/EndpointArticle";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$projectId/e/$endpoint");

export function ProjectEndpoint() {
  const { projectId, endpoint: slug } = route.useParams();
  const project = useProject();
  const trpc = useTRPC();
  const { data: endpoint } = useSuspenseQuery(
    trpc.projects.endpoint.queryOptions({ id: projectId, slug }),
  );
  return (
    <EndpointArticle
      base={{ kind: "team", projectId }}
      outline={project.outline}
      endpoint={endpoint}
    />
  );
}
