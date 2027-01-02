import type { Message } from "~/features/chat/types";
import { memo } from "react";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { timeLabel } from "~/features/clock/format";
import { ReactionBar } from "~/features/emojis/components/ReactionBar";
import { AttachmentList } from "~/features/files/components/AttachmentList";
import { usePeople } from "~/features/members/use-people";
import { AuthorAvatar } from "~/features/messages/components/AuthorAvatar";
import { MessageBody } from "~/features/messages/components/MessageBody";
import { ThreadLink } from "~/features/messages/components/ThreadLink";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** One message. A long press opens what one can do with it. */
export const MessageItem = memo(function MessageItem({
  message,
  compact,
  newReplies,
  thread,
}: {
  message: Message;
  compact: boolean;
  newReplies: boolean;
  // The root of the thread on the screen. Null in the channel itself.
  thread: string | null;
}) {
  const colors = useColors();
  const { nameOf } = usePeople();

  function openActions() {
    void impactAsync(ImpactFeedbackStyle.Light);
    router.push({
      pathname: "/message",
      params: { id: message.id, thread: thread ?? undefined },
    });
  }

  const threadLink = thread ? null : (
    <ThreadLink message={message} isNew={newReplies} />
  );
  if (message.deleted)
    return (
      <View style={[styles.row, styles.first]}>
        <View style={styles.gutter} />
        <View style={styles.content}>
          <Text style={[styles.deleted, { color: colors.fgSubtle }]}>
            This message was deleted.
          </Text>
          {threadLink}
        </View>
      </View>
    );

  return (
    <Pressable
      onLongPress={openActions}
      delayLongPress={300}
      accessibilityActions={[{ name: "longpress", label: "Message actions" }]}
      onAccessibilityAction={openActions}
      style={({ pressed }) => [
        styles.row,
        compact ? styles.next : styles.first,
        pressed && { backgroundColor: colors.pressed },
      ]}
    >
      <View style={styles.gutter}>
        {compact ? null : <AuthorAvatar message={message} />}
      </View>
      <View style={styles.content}>
        {compact ? null : (
          <View style={styles.head}>
            <Text
              numberOfLines={1}
              style={[styles.author, { color: colors.fg }]}
            >
              {message.botName ?? nameOf(message.authorId)}
            </Text>
            {message.botName && !message.via ? (
              <Icon name="bot" color={colors.fgSubtle} size={15} />
            ) : null}
            <Text style={[styles.time, { color: colors.fgSubtle }]}>
              {timeLabel(message.createdAt)}
            </Text>
            {message.via ? (
              <Text
                numberOfLines={1}
                style={[styles.via, { color: colors.fgSubtle }]}
              >
                via {message.via}
              </Text>
            ) : null}
          </View>
        )}
        {message.body ? <MessageBody body={message.body} /> : null}
        {message.editedAt ? (
          <Text style={[styles.edited, { color: colors.fgSubtle }]}>
            (edited)
          </Text>
        ) : null}
        <AttachmentList message={message} onLongPress={openActions} />
        <ReactionBar message={message} />
        {threadLink}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, paddingHorizontal: 14 },
  first: { paddingTop: 8, paddingBottom: 3 },
  next: { paddingVertical: 3 },
  gutter: { width: 36 },
  content: { flex: 1, minWidth: 0 },
  head: { flexDirection: "row", alignItems: "center", gap: 7 },
  author: {
    flexShrink: 1,
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 21,
  },
  time: { fontFamily: fonts.mono, fontSize: 12 },
  via: { flexShrink: 1, fontFamily: fonts.body, fontSize: 12 },
  edited: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16 },
  deleted: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
});
