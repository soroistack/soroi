import type { Channel } from "~/features/chat/types";
import { useEffect, useMemo, useState } from "react";
import { useIsFocused } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "~/features/account/session";
import { chatName, otherPerson } from "~/features/channels/chat-name";
import { JoinBar } from "~/features/channels/components/JoinBar";
import { useHistory } from "~/features/channels/use-history";
import { markRead } from "~/features/chat/actions";
import { unreadOf } from "~/features/chat/merge";
import { chat, useChat } from "~/features/chat/store";
import { Composer } from "~/features/composer/components/Composer";
import { Avatar } from "~/features/members/components/Avatar";
import { usePeople } from "~/features/members/use-people";
import { MessageList } from "~/features/messages/components/MessageList";
import { listRows } from "~/features/messages/list-rows";
import { showChannel } from "~/features/push/push";
import { ScreenHeader } from "~/features/shell/components/ScreenHeader";
import { ConnectionNote } from "~/features/sync/components/ConnectionNote";
import { useSyncStatus } from "~/features/sync/status";
import { fonts, useColors } from "~/features/theme/theme";

function openedAt(channelId: string, me: string) {
  const { rooms, reads } = chat();
  const readUpTo = reads[channelId];
  const room = rooms[channelId];
  const { count, notices } = unreadOf(room, readUpTo, me);
  if (readUpTo === undefined || !(count + notices)) return null;
  return { readUpTo, last: room?.messages.at(-1)?.seq ?? 0 };
}

export function ChannelView({ channel }: { channel: Channel }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { userId } = useAccount();
  const { memberOf, nameOf } = usePeople();
  const { online } = useSyncStatus();
  const room = useChat((state) => state.rooms[channel.id]);
  const outbox = useChat((state) => state.outbox);
  const { joined, missing, loadingOlder, older } = useHistory(channel);
  const [opened] = useState(() => openedAt(channel.id, userId));
  const last = room?.messages.at(-1)?.seq ?? 0;
  const name = chatName(channel, userId, nameOf);
  const title = channel.kind === "channel" ? `#${name}` : name;

  useEffect(() => {
    if (focused && joined) markRead(channel.id, last);
  }, [focused, joined, channel.id, last]);

  useEffect(() => {
    if (!focused) return;
    void showChannel(channel.id);
    return () => void showChannel(null);
  }, [focused, channel.id]);

  const rows = useMemo(() => {
    const from = room?.from ?? null;
    return listRows({
      // Sync also brings old messages that changed, and a gap may lie before the loaded ones.
      messages:
        from === null
          ? []
          : room!.messages.filter(
              (message) =>
                message.seq >= from &&
                !message.parentId &&
                (!message.deleted || message.replyCount > 0),
            ),
      waiting: outbox.filter(
        (item) => item.channelId === channel.id && !item.parentId,
      ),
      opened,
      me: userId,
    });
  }, [room, outbox, channel.id, opened, userId]);

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={-insets.bottom}
      style={[styles.screen, { paddingBottom: insets.bottom }]}
    >
      <ScreenHeader
        title={title}
        subtitle={channel.topic}
        leading={
          channel.kind === "direct" ? (
            <Avatar size={30} person={memberOf(otherPerson(channel, userId))} />
          ) : undefined
        }
      />
      <ConnectionNote />
      <MessageList
        rows={rows}
        thread={null}
        empty={
          !missing
            ? "No messages yet. Write the first one."
            : online === false
              ? "The messages load when you are online."
              : "Loading messages."
        }
        loadingOlder={loadingOlder}
        onOlder={older}
      />
      {channel.archivedAt ? (
        <Text style={[styles.note, { color: colors.fgMuted }]}>
          This channel is archived. It takes no new messages.
        </Text>
      ) : joined ? (
        <Composer
          channel={channel}
          parentId={null}
          placeholder={`Message ${title}`}
        />
      ) : (
        <JoinBar channel={channel} />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  note: {
    padding: 16,
    fontFamily: fonts.body,
    fontSize: 14,
    textAlign: "center",
  },
});
