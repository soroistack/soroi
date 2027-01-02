import { useSuspenseQuery } from "@tanstack/react-query";
import { useSpaceApi } from "~/features/personal/components/use-space-api";

export function useChannel(channelId: string) {
  const trpc = useSpaceApi();
  return useSuspenseQuery(trpc.channels.get.queryOptions({ channelId })).data;
}

export type ChannelData = ReturnType<typeof useChannel>;
