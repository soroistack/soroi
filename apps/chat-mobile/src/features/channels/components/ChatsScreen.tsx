import type { Channel } from "~/features/chat/types";
import { useState } from "react";
import { router } from "expo-router";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "~/features/account/session";
import { chatName, otherPerson } from "~/features/channels/chat-name";
import { ChatRow } from "~/features/channels/components/ChatRow";
import { ListHeading } from "~/features/channels/components/ListHeading";
import { unreadOf } from "~/features/chat/merge";
import { useChat } from "~/features/chat/store";
import { shortStamp } from "~/features/clock/format";
import { Avatar } from "~/features/members/components/Avatar";
import { usePeople } from "~/features/members/use-people";
import { messagePlainText } from "~/features/messages/message-text";
import { AppHeader } from "~/features/shell/components/AppHeader";
import { ConnectionNote } from "~/features/sync/components/ConnectionNote";
import { syncNow } from "~/features/sync/engine";
import { useSyncStatus } from "~/features/sync/status";
import { fonts, useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { Icon } from "~/features/ui/components/Icon";

const open = (id: string) =>
  router.push({ pathname: "/c/[id]", params: { id } });

/** The first screen: the channels the person is in and their direct messages. */
export function ChatsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { userId, workspace } = useAccount();
  const state = useChat((all) => all);
  const { online } = useSyncStatus();
  const { memberOf, nameOf } = usePeople();
  const [refreshing, setRefreshing] = useState(false);

  const all = Object.values(state.channels);
  const channels = all
    .filter(
      (channel) =>
        channel.kind === "channel" &&
        !channel.archivedAt &&
        channel.id in state.reads,
    )
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
  const lastAt = (channel: Channel) => channel.lastMessageAt ?? "";
  const directs = all
    .filter(
      (channel) =>
        channel.kind === "direct" &&
        (channel.lastMessageAt ||
          state.outbox.some((item) => item.channelId === channel.id)),
    )
    .sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
  const unread = (channel: Channel) =>
    unreadOf(state.rooms[channel.id], state.reads[channel.id], userId);

  function lastLine(channel: Channel) {
    const last = state.rooms[channel.id]?.messages.findLast(
      (message) => !message.deleted && !message.parentId,
    );
    if (!last) return undefined;
    const text =
      messagePlainText(last.body, nameOf).replace(/\s+/g, " ") ||
      last.attachments.map((file) => file.name).join(", ");
    return last.authorId === userId ? `You: ${text}` : text;
  }

  async function refresh() {
    setRefreshing(true);
    await syncNow();
    setRefreshing(false);
  }

  return (
    <View style={styles.screen}>
      <AppHeader
        subtitle={workspace}
        actions={
          <HeaderButton
            icon="settings"
            label="Settings"
            onPress={() => router.push("/settings")}
          />
        }
      />
      <ConnectionNote />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.fgSubtle}
          />
        }
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + 24 },
        ]}
      >
        {state.cursor === null ? (
          <Text style={[styles.empty, { color: colors.fgSubtle }]}>
            {online === false
              ? "Your chats load when you are online."
              : "Loading your chats."}
          </Text>
        ) : (
          <>
            <ListHeading
              label="Channels"
              icon="search"
              action="All channels"
              onPress={() => router.push("/browse")}
            />
            {channels.map((channel) => (
              <ChatRow
                key={channel.id}
                leading={<Icon name="hash" color={colors.fgSubtle} size={20} />}
                name={chatName(channel, userId, nameOf)}
                unread={unread(channel)}
                onPress={() => open(channel.id)}
              />
            ))}
            <ListHeading
              label="Direct messages"
              icon="add"
              action="New direct message"
              onPress={() => router.push("/people")}
            />
            {directs.map((channel) => (
              <ChatRow
                key={channel.id}
                leading={
                  <Avatar
                    size={32}
                    person={memberOf(otherPerson(channel, userId))}
                  />
                }
                name={chatName(channel, userId, nameOf)}
                detail={lastLine(channel)}
                stamp={
                  channel.lastMessageAt
                    ? shortStamp(channel.lastMessageAt)
                    : undefined
                }
                unread={unread(channel)}
                onPress={() => open(channel.id)}
              />
            ))}
            {directs.length ? null : (
              <Text
                onPress={() => router.push("/people")}
                style={[styles.empty, { color: colors.fgSubtle }]}
              >
                Write to someone
              </Text>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: 4 },
  empty: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.body,
    fontSize: 15,
  },
});
