import type { Shown } from "~/features/grid/geometry";
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ROW_H } from "~/features/grid/geometry";
import { fillColor, fonts, useColors, useIsDark } from "~/features/theme/theme";

/** One filled cell. Empty cells draw nothing; the grid lines sit under them. */
export const CellText = memo(function CellText({
  left,
  top,
  width,
  shown,
  number,
}: {
  left: number;
  top: number;
  width: number;
  shown: Shown;
  number: boolean;
}) {
  const colors = useColors();
  const dark = useIsDark();
  return (
    <View
      style={[
        styles.cell,
        {
          left,
          top,
          width,
          backgroundColor: shown.fill ? fillColor(shown.fill, dark) : undefined,
        },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.text,
          {
            color: shown.error ? colors.del : colors.fg,
            textAlign: shown.align,
            fontFamily: shown.bold
              ? fonts.semibold
              : number
                ? fonts.mono
                : fonts.body,
          },
          // Geist has no italic file here, so italic is slanted by hand.
          shown.italic && styles.italic,
        ]}
      >
        {shown.text}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  cell: {
    position: "absolute",
    height: ROW_H,
    justifyContent: "center",
    paddingHorizontal: 5,
    overflow: "hidden",
  },
  text: { fontSize: 13 },
  italic: { transform: [{ skewX: "-10deg" }] },
});
