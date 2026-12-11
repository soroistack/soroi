import type { Pos } from "~/features/grid/selection";
import { Pressable, StyleSheet, Text } from "react-native";
import { cellName } from "~/features/formulas/address";
import { fonts, useColors } from "~/features/theme/theme";

/** The active cell's address and what was typed in it. A tap starts the edit. */
export function CellBar({
  pos,
  text,
  editing,
  onPress,
}: {
  pos: Pos;
  text: string;
  editing: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Edit cell ${cellName(pos.row, pos.col)}`}
      disabled={editing}
      onPress={onPress}
      style={({ pressed }) => [
        styles.bar,
        { backgroundColor: pressed ? colors.pressed : colors.surface },
      ]}
    >
      <Text style={[styles.name, { color: colors.fgMuted }]}>
        {cellName(pos.row, pos.col)}
      </Text>
      <Text
        numberOfLines={1}
        style={[styles.text, { color: text ? colors.fg : colors.fgSubtle }]}
      >
        {text || (editing ? "" : "Empty. Tap the cell again to type.")}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 36,
    paddingHorizontal: 12,
  },
  name: { fontFamily: fonts.monoMedium, fontSize: 13, minWidth: 40 },
  text: { flex: 1, fontFamily: fonts.mono, fontSize: 13 },
});
