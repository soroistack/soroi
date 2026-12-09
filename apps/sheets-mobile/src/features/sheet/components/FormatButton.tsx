import type { IconName } from "~/features/ui/components/Icon";
import { Pressable, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** A format tool. A format that is on gets the brighter fill. */
export function FormatButton({
  icon,
  text,
  label,
  on = false,
  onPress,
}: {
  icon?: IconName;
  text?: string;
  label: string;
  on?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const color = on ? colors.fg : colors.fgMuted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: on
            ? colors.selected
            : pressed
              ? colors.pressed
              : "transparent",
        },
      ]}
    >
      {icon ? <Icon name={icon} color={color} size={19} /> : null}
      {text ? <Text style={[styles.text, { color }]}>{text}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { fontFamily: fonts.monoMedium, fontSize: 14 },
});
