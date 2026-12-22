import type { Message } from "~/features/chat/types";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { shortStamp } from "~/features/clock/format";
import { fonts, useColors } from "~/features/theme/theme";

export function ThreadLink({
  message,
  isNew,
}: {
  message: Message;
  isNew: boolean;
}) {
  const colors = useColors();
  if (!message.replyCount) return null;
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      onPress={() =>
        router.push({
          pathname: "/thread/[id]",
          params: { id: message.id, channel: message.channelId },
        })
      }
      style={({ pressed }) => [styles.link, pressed && { opacity: 0.5 }]}
    >
      <Text style={[styles.count, { color: colors.accent }]}>
        {message.replyCount} {message.replyCount === 1 ? "reply" : "replies"}
      </Text>
      {isNew ? (
        <Text style={[styles.isNew, { color: colors.fg }]}>New</Text>
      ) : null}
      {message.lastReplyAt ? (
        <Text style={[styles.last, { color: colors.fgSubtle }]}>
          Last {shortStamp(message.lastReplyAt)}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 30,
    marginTop: 2,
  },
  count: { fontFamily: fonts.semibold, fontSize: 14 },
  isNew: { fontFamily: fonts.medium, fontSize: 13 },
  last: { fontFamily: fonts.body, fontSize: 13 },
});
