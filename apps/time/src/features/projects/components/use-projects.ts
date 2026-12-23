import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function useProjects() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.projects.list.queryOptions());
  const byId = new Map(data.projects.map((item) => [item.id, item]));
  return {
    ...data,
    projectOf: (id: string | null | undefined) =>
      id ? (byId.get(id) ?? null) : null,
  };
}
