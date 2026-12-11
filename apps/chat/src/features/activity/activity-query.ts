import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "~/platform/root-router";

export function activityQuery(trpc: TRPCOptionsProxy<AppRouter>) {
  return trpc.messages.activity.infiniteQueryOptions(
    {},
    { getNextPageParam: (page) => page.olderCursor },
  );
}
