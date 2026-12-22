import { useState } from "react";
import { setStringAsync } from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "~/features/account/session";
import { deleteMessage, react } from "~/features/chat/actions";
import { findMessage, useChat } from "~/features/chat/store";
import { startEdit } from "~/features/composer/drafts";
import { EmojiGlyph } from "~/features/emojis/components/EmojiGlyph";
import { quickEmojis, rememberEmoji } from "~/features/emojis/recent-emojis";
import { usePeople } from "~/features/members/use-people";
import { decodeMentions } from "~/features/messages/mentions";
import { messagePlainText } from "~/features/messages/message-text";
import { showError } from "~/features/notice/notice";
import { radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { MenuRow } from "~/features/ui/components/MenuRow";

/** What one can do with a message, on a sheet from below. */
export function MessageActionsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id, thread } = useLocalSearchParams<{
    id: string;
    thread?: string;
  }>();
  const { userId } = useAccount();
  const { memberOf, nameOf } = usePeople();
  const joined = useChat((state) => {
    const message = findMessage(id);
    return message !== undefined && message.channelId in state.reads;
  });
  const [emojis] = useState(quickEmojis);
  const [armed, setArmed] = useState(false);
  const message = findMessage(id);
  if (!message) return null;

  const mine = message.authorId === userId;
  const role = memberOf(userId)?.role;
  const reacted = (emoji: string) =>
    message.reactions.some(
      (item) => item.emoji === emoji && item.userIds.includes(userId),
    );

  return (
    <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.emojis}>
        {emojis.map((emoji) => (
          <Pressable
            key={emoji}
            accessibilityRole="button"
            accessibilityLabel={`React with ${emoji}`}
            onPress={() => {
              router.back();
              rememberEmoji(emoji);
              void react(id, userId, emoji, !reacted(emoji)).catch(showError);
            }}
            style={({ pressed }) => [
              styles.emoji,
              {
                backgroundColor: reacted(emoji)
                  ? colors.accentSoft
                  : colors.raised,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <EmojiGlyph emoji={emoji} size={22} />
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More emojis"
          onPress={() =>
            router.replace({ pathname: "/emoji", params: { message: id } })
          }
          style={[styles.emoji, { backgroundColor: colors.raised }]}
        >
          <Icon name="react" color={colors.fgMuted} size={22} />
        </Pressable>
      </View>
      {thread ? null : (
        <MenuRow
          label="Reply in thread"
          onPress={() =>
            router.replace({
              pathname: "/thread/[id]",
              params: { id, channel: message.channelId },
            })
          }
        />
      )}
      {message.body ? (
        <MenuRow
          label="Copy text"
          onPress={() => {
            void setStringAsync(messagePlainText(message.body, nameOf));
            router.back();
          }}
        />
      ) : null}
      {mine && joined ? (
        <MenuRow
          label="Edit"
          onPress={() => {
            router.back();
            startEdit(
              thread ?? message.channelId,
              id,
              decodeMentions(message.body, (personId) =>
                memberOf(personId) ? nameOf(personId) : null,
              ),
            );
          }}
        />
      ) : null}
      {mine || role === "owner" || role === "admin" ? (
        <MenuRow
          danger
          label={armed ? "Tap again to delete" : "Delete"}
          onPress={() => {
            if (!armed) return setArmed(true);
            router.back();
            void deleteMessage(message).catch(showError);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { padding: 12, paddingTop: 24 },
  emojis: { flexDirection: "row", gap: 6, marginBottom: 8 },
  emoji: {
    flex: 1,
    height: 44,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
});
