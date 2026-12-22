import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function useOpenCalls() {
  const trpc = useTRPC();
  return useSuspenseQuery(trpc.calls.open.queryOptions()).data;
}

export type OpenCall = ReturnType<typeof useOpenCalls>[number];
