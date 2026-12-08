import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "~/platform/root-router";

// One query per filter. The route loader and the page use the same options, so the server render is the first page.
export function feedQuery(
  trpc: TRPCOptionsProxy<AppRouter>,
  groupId: string | null,
) {
  return trpc.posts.feed.infiniteQueryOptions(
    { groupId },
    { getNextPageParam: (last) => last.nextCursor ?? undefined },
  );
}
