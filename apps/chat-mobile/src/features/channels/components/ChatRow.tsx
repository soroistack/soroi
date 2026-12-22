import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { UnreadBadge } from "~/features/channels/components/UnreadBadge";
import { fonts, radius, useColors } from "~/features/theme/theme";

/** A flat row for a channel or a person: a mark, a name and an optional line under it. */
export function ChatRow({
  leading,
  name,
  detail,
  stamp,
  unread = { count: 0, notices: 0 },
  onPress,
}: {
  leading: ReactNode;
  name: string;
  detail?: string;
  stamp?: string;
  unread?: { count: number; notices: number };
  onPress: () => void;
}) {
  const colors = useColors();
  const isNew = unread.count + unread.notices > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        isNew ? `${name}, ${unread.notices || unread.count} new` : name
      }
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.pressed },
      ]}
    >
      <View style={styles.leading}>{leading}</View>
      <View style={styles.text}>
        <Text
          numberOfLines={1}
          style={[
            styles.name,
            {
              color: isNew ? colors.fg : colors.fgMuted,
              fontFamily: isNew ? fonts.semibold : fonts.body,
            },
          ]}
        >
          {name}
        </Text>
        {detail ? (
          <Text
            numberOfLines={1}
            style={[styles.detail, { color: colors.fgSubtle }]}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      {stamp ? (
        <Text style={[styles.stamp, { color: colors.fgSubtle }]}>{stamp}</Text>
      ) : null}
      <UnreadBadge {...unread} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.control,
  },
  leading: { width: 32, alignItems: "center" },
  text: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, lineHeight: 22 },
  detail: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  stamp: {
    fontFamily: fonts.body,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
});
