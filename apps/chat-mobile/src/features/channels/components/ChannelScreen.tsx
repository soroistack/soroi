import { useLocalSearchParams } from "expo-router";
import { ChannelView } from "~/features/channels/components/ChannelView";
import { MissingChat } from "~/features/channels/components/MissingChat";
import { useChat } from "~/features/chat/store";

export function ChannelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const channel = useChat((state) => state.channels[id]);
  if (!channel) return <MissingChat />;
  return <ChannelView key={id} channel={channel} />;
}
