import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function useChannel(channelId: string) {
  const trpc = useTRPC();
  return useSuspenseQuery(trpc.channels.get.queryOptions({ channelId })).data;
}

export type ChannelData = ReturnType<typeof useChannel>;
