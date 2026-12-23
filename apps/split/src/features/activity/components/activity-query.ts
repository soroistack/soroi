import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "~/platform/root-router";

// The same options in the route loader and the page, so the loader's data is what the page reads.
export function activityQuery(
  trpc: TRPCOptionsProxy<AppRouter>,
  groupId?: string,
) {
  return trpc.activity.list.infiniteQueryOptions(
    { groupId },
    { getNextPageParam: (page) => page.nextCursor },
  );
}
