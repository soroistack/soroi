import type { Member } from "~/features/chat/types";
import type { Typed } from "~/features/messages/format-input";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useChat } from "~/features/chat/store";
import { EmojiGlyph } from "~/features/emojis/components/EmojiGlyph";
import { searchEmojis } from "~/features/emojis/emoji-search";
import { unicodeEmojis } from "~/features/emojis/unicode-emojis";
import { Avatar } from "~/features/members/components/Avatar";
import { mentionLabel } from "~/features/messages/mentions";
import { fonts, radius, useColors } from "~/features/theme/theme";

const MAX = 5;

/** The people or emojis that fit what is being typed after "@" or ":". */
export function Suggestions({
  typed,
  people,
  onPick,
}: {
  typed: Typed;
  people: Member[];
  onPick: (piece: string) => void;
}) {
  const colors = useColors();
  const emojis = useChat((state) => state.emojis);
  const wanted = typed.text.toLowerCase();
  const rows =
    typed.kind === "mention"
      ? people
          .filter((person) =>
            [...person.name.split(" "), person.email].some((word) =>
              word.toLowerCase().startsWith(wanted),
            ),
          )
          .slice(0, MAX)
          .map((person) => ({
            key: person.userId,
            mark: <Avatar size={26} person={person} />,
            label: mentionLabel(person),
            piece: `@${mentionLabel(person)} `,
          }))
      : searchEmojis(typed.text, emojis, unicodeEmojis(), MAX).map(
          (choice) => ({
            key: choice.emoji,
            mark: <EmojiGlyph emoji={choice.emoji} size={20} />,
            label: choice.label,
            piece: `${choice.emoji} `,
          }),
        );
  if (!rows.length) return null;
  return (
    <View>
      {rows.map((row) => (
        <Pressable
          key={row.key}
          accessibilityRole="button"
          onPress={() => onPick(row.piece)}
          style={({ pressed }) => [
            styles.row,
            pressed && { backgroundColor: colors.raised },
          ]}
        >
          <View style={styles.mark}>{row.mark}</View>
          <Text numberOfLines={1} style={[styles.label, { color: colors.fg }]}>
            {row.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8,
    borderRadius: radius.control,
  },
  mark: { width: 28, alignItems: "center" },
  label: { flexShrink: 1, fontFamily: fonts.body, fontSize: 15 },
});
