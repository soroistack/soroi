import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";

/** One day of the month grid: the date and a dot per calendar with something on it. */
export const DayCell = memo(function DayCell({
  date,
  label,
  dots,
  inMonth,
  today,
  selected,
  onPress,
}: {
  date: string;
  label: string;
  dots: string[];
  inMonth: boolean;
  today: boolean;
  selected: boolean;
  onPress: (date: string) => void;
}) {
  const colors = useColors();
  const ink = today ? colors.accent : inMonth ? colors.fg : colors.fgSubtle;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={date}
      accessibilityState={{ selected }}
      onPress={() => onPress(date)}
      style={({ pressed }) => [
        styles.cell,
        selected && { backgroundColor: colors.selected },
        pressed && !selected && { backgroundColor: colors.pressed },
      ]}
    >
      <Text
        style={[
          styles.number,
          { color: ink },
          (today || selected) && { fontFamily: fonts.semibold },
        ]}
      >
        {label}
      </Text>
      <View style={styles.dots}>
        {dots.map((color, index) => (
          <View
            key={`${color}${index}`}
            style={[styles.dot, { backgroundColor: color }]}
          />
        ))}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  cell: {
    flex: 1,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: radius.control,
  },
  number: { fontFamily: fonts.medium, fontSize: 15 },
  dots: { flexDirection: "row", gap: 3, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
});
