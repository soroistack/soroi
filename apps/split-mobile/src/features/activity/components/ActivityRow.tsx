import type { ActivityItemData } from "~/features/api/types";
import { Pressable, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";

function timeText(at: string) {
  return new Date(at).toLocaleString("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

// One change: who, what, the changed fields of an edit, and when. `showGroup` names the group.
export function ActivityRow({
  item,
  showGroup = false,
  onPress,
}: {
  item: ActivityItemData;
  showGroup?: boolean;
  onPress?: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.pressed },
      ]}
    >
      <Text style={[styles.text, { color: colors.fg }]}>
        <Text style={styles.actor}>{item.isYou ? "You" : item.actorName}</Text>{" "}
        {item.text}
      </Text>
      {item.changes.map((line) => (
        <Text key={line} style={[styles.change, { color: colors.fgMuted }]}>
          {line}
        </Text>
      ))}
      <Text style={[styles.meta, { color: colors.fgSubtle }]}>
        {timeText(item.createdAt)}
        {showGroup ? ` · ${item.groupName}` : ""}
        {item.via ? ` · via ${item.via}` : ""}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: radius.control,
    gap: 3,
  },
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  actor: { fontFamily: fonts.medium },
  change: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  meta: { fontFamily: fonts.body, fontSize: 12 },
});
