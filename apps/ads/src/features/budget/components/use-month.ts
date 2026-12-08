import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function useMonth() {
  const trpc = useTRPC();
  return useSuspenseQuery(trpc.budget.month.queryOptions()).data;
}
