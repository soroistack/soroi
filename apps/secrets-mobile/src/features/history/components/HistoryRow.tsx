import type { HistoryEntry } from "~/features/vault/vault-state";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

function change(entry: HistoryEntry, previous: HistoryEntry | undefined) {
  if (!previous) return "Created";
  if (entry.deleted && !previous.deleted) return "Moved to trash";
  if (!entry.deleted && previous.deleted) return "Restored";
  if (entry.valueChanged) return "Secret changed";
  return "Edited";
}

export function HistoryRow({
  entry,
  previous,
  current,
  selected,
  onPress,
}: {
  entry: HistoryEntry;
  previous: HistoryEntry | undefined;
  current: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const agent = entry.source.startsWith("agent:");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: selected
            ? colors.selected
            : pressed
              ? colors.pressed
              : "transparent",
        },
      ]}
    >
      {agent ? <Icon name="agent" color={colors.accent} size={16} /> : null}
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.fg }]}>
          {change(entry, previous)}
          {current ? " (current)" : ""}
        </Text>
        <Text style={[styles.meta, { color: colors.fgSubtle }]}>
          Version {entry.version}, {when(entry.updatedAt)}
          {agent ? ", by an agent" : ""}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.medium, fontSize: 15 },
  meta: { fontFamily: fonts.body, fontSize: 13 },
});
