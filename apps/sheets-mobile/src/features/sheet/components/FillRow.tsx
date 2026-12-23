import type { Fill } from "~/features/workbooks/format";
import { Pressable, StyleSheet, View } from "react-native";
import {
  fillColor,
  radius,
  useColors,
  useIsDark,
} from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { FILLS } from "~/features/workbooks/format";

/** The six fills of Sheets and No fill. The current one is drawn a little larger. */
export function FillRow({
  value,
  onPick,
}: {
  value: Fill | null;
  onPick: (fill: Fill | null) => void;
}) {
  const colors = useColors();
  const dark = useIsDark();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="No fill"
        onPress={() => onPick(null)}
        style={[
          styles.swatch,
          { backgroundColor: value === null ? colors.selected : colors.raised },
        ]}
      >
        <Icon name="close" color={colors.fgMuted} size={16} />
      </Pressable>
      {FILLS.map((fill) => (
        <Pressable
          key={fill}
          accessibilityRole="button"
          accessibilityLabel={`Fill ${fill}`}
          accessibilityState={{ selected: value === fill }}
          onPress={() => onPick(fill)}
          style={[
            styles.swatch,
            { backgroundColor: fillColor(fill, dark) },
            value === fill && { transform: [{ scale: 1.12 }] },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
});
