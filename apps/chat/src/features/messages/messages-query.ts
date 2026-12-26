import type { SpaceApi } from "~/features/personal/components/use-space-api";

// Route loaders and the page share these options, so the server-rendered page has the same query.
export function messagesQuery(
  trpc: Pick<SpaceApi, "messages">,
  channelId: string,
) {
  return trpc.messages.list.infiniteQueryOptions(
    { channelId },
    { getNextPageParam: (page) => page.olderCursor },
  );
}

// An optimistic message has this seq until the server answers.
export const PENDING_SEQ = Number.MAX_SAFE_INTEGER;
