import { Pressable, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";

/** A flat row in a menu sheet, with a pressed highlight. */
export function MenuRow({
  label,
  danger = false,
  disabled = false,
  onPress,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? colors.pressed : "transparent",
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      <Text style={[styles.label, { color: danger ? colors.del : colors.fg }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: radius.control,
  },
  label: { fontFamily: fonts.body, fontSize: 16 },
});
