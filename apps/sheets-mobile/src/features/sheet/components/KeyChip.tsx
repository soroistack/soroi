import type { IconName } from "~/features/ui/components/Icon";
import { Pressable, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** A key above the keyboard. `strong` is the main action. */
export function KeyChip({
  label,
  icon,
  strong = false,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  icon?: IconName;
  strong?: boolean;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const color = strong ? colors.accentInk : colors.fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: strong ? colors.accent : colors.raised,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {icon ? <Icon name={icon} color={color} size={16} /> : null}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minWidth: 40,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: radius.control,
    justifyContent: "center",
  },
  label: { fontFamily: fonts.monoMedium, fontSize: 15 },
});
