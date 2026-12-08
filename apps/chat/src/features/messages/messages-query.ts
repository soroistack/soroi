import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "~/platform/root-router";

// Route loaders and the page share these options, so the server-rendered page has the same query.
export function messagesQuery(
  trpc: TRPCOptionsProxy<AppRouter>,
  channelId: string,
) {
  return trpc.messages.list.infiniteQueryOptions(
    { channelId },
    { getNextPageParam: (page) => page.olderCursor },
  );
}

// An optimistic message has this seq until the server answers.
export const PENDING_SEQ = Number.MAX_SAFE_INTEGER;
