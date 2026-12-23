import type { SpaceApi } from "~/features/personal/components/use-space-api";

export function activityQuery(trpc: Pick<SpaceApi, "messages">) {
  return trpc.messages.activity.infiniteQueryOptions(
    {},
    { getNextPageParam: (page) => page.olderCursor },
  );
}
