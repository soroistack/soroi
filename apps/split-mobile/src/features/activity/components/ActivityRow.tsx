import type { ActivityItemData } from "~/features/api/types";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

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
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Text style={[styles.text, { color: colors.fg }]}>
        <Text style={styles.actor}>{item.isYou ? "You" : item.actorName}</Text>{" "}
        {item.text}
      </Text>
      {item.via ? (
        <View style={[styles.via, { backgroundColor: colors.raised }]}>
          <Icon name="agent" color={colors.fgSubtle} size={12} />
          <Text style={[styles.meta, { color: colors.fgSubtle }]}>
            via {item.via}
          </Text>
        </View>
      ) : null}
      {item.changes.map((line) => (
        <Text key={line} style={[styles.change, { color: colors.fgMuted }]}>
          {line}
        </Text>
      ))}
      <Text style={[styles.meta, { color: colors.fgSubtle }]}>
        {timeText(item.createdAt)}
        {showGroup ? ` · ${item.groupName}` : ""}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, gap: 4 },
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  actor: { fontFamily: fonts.semibold },
  via: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  change: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
  },
  meta: { fontFamily: fonts.body, fontSize: 12 },
});
