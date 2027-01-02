import type { Message } from "~/features/chat/types";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAccount } from "~/features/account/session";
import { react } from "~/features/chat/actions";
import { EmojiGlyph } from "~/features/emojis/components/EmojiGlyph";
import { usePeople } from "~/features/members/use-people";
import { showError } from "~/features/notice/notice";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

export function ReactionBar({ message }: { message: Message }) {
  const colors = useColors();
  const { userId } = useAccount();
  const { nameOf } = usePeople();
  if (!message.reactions.length) return null;
  return (
    <View style={styles.bar}>
      {message.reactions.map(({ emoji, userIds }) => {
        const mine = userIds.includes(userId);
        const who = userIds
          .map((id) => (id === userId ? "You" : nameOf(id)))
          .join(", ");
        return (
          <Pressable
            key={emoji}
            accessibilityRole="button"
            accessibilityState={{ selected: mine }}
            accessibilityLabel={`${who} reacted with ${emoji}`}
            onPress={() =>
              void react(message.id, userId, emoji, !mine).catch(showError)
            }
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: mine ? colors.accentSoft : colors.raised,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <EmojiGlyph emoji={emoji} size={15} />
            <Text
              style={[
                styles.count,
                { color: mine ? colors.accent : colors.fgMuted },
              ]}
            >
              {userIds.length}
            </Text>
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add reaction"
        hitSlop={6}
        onPress={() =>
          router.push({ pathname: "/emoji", params: { message: message.id } })
        }
        style={styles.add}
      >
        <Icon name="react" color={colors.fgSubtle} size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  chip: {
    height: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    borderRadius: radius.chip,
  },
  count: { fontFamily: fonts.monoMedium, fontSize: 12 },
  add: {
    width: 32,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
});
