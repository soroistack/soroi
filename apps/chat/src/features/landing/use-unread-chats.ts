import type { DemoBackend } from "~/features/landing/demo-backend";
import { useSuspenseQuery } from "@tanstack/react-query";

export function useUnreadChats({ trpc, queryClient }: DemoBackend) {
  const { data } = useSuspenseQuery(
    trpc.channels.sidebar.queryOptions(),
    queryClient,
  );
  return [...data.channels, ...data.directs].filter((item) => item.unread)
    .length;
}
