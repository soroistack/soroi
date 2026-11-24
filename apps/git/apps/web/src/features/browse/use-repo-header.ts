import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// The repo header, loaded by the repo layout route.
export function useRepoHeader(ns: string, name: string) {
  const trpc = useTRPC();
  return useSuspenseQuery(trpc.browse.repo.queryOptions({ ns, name })).data;
}
