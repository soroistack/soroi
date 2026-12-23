import type { Workbook } from "~/features/book/model";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

function when(ms: number) {
  const date = new Date(ms);
  const today = new Date();
  if (date.toDateString() === today.toDateString())
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return date.toLocaleDateString([], {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

/** One sheet in the list: its title, when it changed, and whether the change has reached the server. */
export function SheetRow({
  book,
  onPress,
  onLongPress,
}: {
  book: Workbook;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const colors = useColors();
  const tabs = book.tabs.length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Long press to delete"
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.pressed : "transparent" },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.surface }]}>
        <Icon name="lines" color={colors.fgMuted} size={18} />
      </View>
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.fg }]}>
          {book.title}
        </Text>
        <Text style={[styles.meta, { color: colors.fgSubtle }]}>
          {when(book.updated)}
          {tabs > 1 ? ` · ${tabs} tabs` : ""}
          {book.sync.dirty ? " · not synced yet" : ""}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.medium, fontSize: 16 },
  meta: { fontFamily: fonts.body, fontSize: 13 },
});
