import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";

export function useProject() {
  const { projectId } = useParams({ from: "/_app/p/$projectId" });
  const trpc = useTRPC();
  return useSuspenseQuery(trpc.projects.outline.queryOptions({ id: projectId }))
    .data;
}
