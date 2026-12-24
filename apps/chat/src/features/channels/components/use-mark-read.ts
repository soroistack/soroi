import { useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSpaceApi } from "~/features/personal/components/use-space-api";

// Marks the channel read up to `seq` while the page is visible. A hidden tab waits until it is shown.
export function useMarkRead(channelId: string, seq: number, enabled: boolean) {
  const trpc = useSpaceApi();
  const queryClient = useQueryClient();
  const sent = useRef(0);
  const { mutate } = useMutation(
    trpc.channels.markRead.mutationOptions({
      onMutate: () =>
        queryClient.setQueryData(trpc.channels.sidebar.queryKey(), (old) => {
          if (!old) return old;
          const clear = <T extends { id: string }>(item: T) =>
            item.id === channelId
              ? { ...item, unread: false, notices: 0 }
              : item;
          return {
            channels: old.channels.map(clear),
            directs: old.directs.map(clear),
          };
        }),
    }),
  );
  useEffect(() => {
    if (!enabled || seq <= sent.current) return;
    const run = () => {
      if (document.visibilityState !== "visible" || seq <= sent.current) return;
      sent.current = seq;
      mutate({ channelId, seq });
    };
    run();
    document.addEventListener("visibilitychange", run);
    return () => document.removeEventListener("visibilitychange", run);
  }, [channelId, seq, enabled, mutate]);
}
