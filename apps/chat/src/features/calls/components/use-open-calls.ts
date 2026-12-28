import { useSuspenseQuery } from "@tanstack/react-query";
import { useSpaceApi } from "~/features/personal/components/use-space-api";

export function useOpenCalls() {
  const trpc = useSpaceApi();
  return useSuspenseQuery(trpc.calls.open.queryOptions()).data;
}

export type OpenCall = ReturnType<typeof useOpenCalls>[number];
