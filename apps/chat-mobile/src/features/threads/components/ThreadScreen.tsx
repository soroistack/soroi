import { useEffect, useMemo } from "react";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "~/features/account/session";
import { chatName } from "~/features/channels/chat-name";
import { MissingChat } from "~/features/channels/components/MissingChat";
import { loadThread } from "~/features/chat/actions";
import { useChat } from "~/features/chat/store";
import { Composer } from "~/features/composer/components/Composer";
import { usePeople } from "~/features/members/use-people";
import { MessageList } from "~/features/messages/components/MessageList";
import { listRows } from "~/features/messages/list-rows";
import { showError } from "~/features/notice/notice";
import { ScreenHeader } from "~/features/shell/components/ScreenHeader";
import { isApiError } from "~/features/sync/api";
import { ConnectionNote } from "~/features/sync/components/ConnectionNote";
import { useSyncStatus } from "~/features/sync/status";

/** A message and its replies. */
export function ThreadScreen() {
  const params = useLocalSearchParams<{ id: string; channel: string }>();
  const insets = useSafeAreaInsets();
  const { userId } = useAccount();
  const { nameOf } = usePeople();
  const { online } = useSyncStatus();
  const channel = useChat((state) => state.channels[params.channel]);
  const room = useChat((state) => state.rooms[params.channel]);
  const outbox = useChat((state) => state.outbox);

  useEffect(() => {
    if (online === false) return;
    loadThread(params.id).catch((error: unknown) => {
      if (!isApiError(error, "network")) showError(error);
    });
  }, [params.id, online]);

  const rows = useMemo(
    () =>
      listRows({
        messages: (room?.messages ?? []).filter(
          (message) =>
            message.id === params.id ||
            (message.parentId === params.id && !message.deleted),
        ),
        waiting: outbox.filter((item) => item.parentId === params.id),
        readUpTo: null,
        me: userId,
      }),
    [room, outbox, params.id, userId],
  );

  if (!channel) return <MissingChat />;
  const name = chatName(channel, userId, nameOf);
  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={-insets.bottom}
      style={[styles.screen, { paddingBottom: insets.bottom }]}
    >
      <ScreenHeader
        title="Thread"
        subtitle={channel.kind === "channel" ? `#${name}` : name}
      />
      <ConnectionNote />
      <MessageList rows={rows} thread={params.id} empty="Loading the thread." />
      {channel.archivedAt ? null : (
        <Composer channel={channel} parentId={params.id} placeholder="Reply" />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
