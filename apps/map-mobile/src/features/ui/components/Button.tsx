import type { ComponentProps } from "react";
import { Feather } from "@expo/vector-icons";
import { StyleSheet, Text } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function Button({
  label,
  icon,
  onPress,
  variant = "primary",
  disabled,
}: {
  label: string;
  icon?: ComponentProps<typeof Feather>["name"];
  onPress: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
}) {
  const colors = useColors();
  const primary = variant === "primary";
  const ink = primary ? colors.accentInk : colors.fg;
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        primary
          ? { backgroundColor: colors.accent }
          : { backgroundColor: colors.raised },
        disabled && { opacity: 0.5 },
      ]}
    >
      {icon ? <Feather name={icon} size={18} color={ink} /> : null}
      <Text style={[styles.label, { color: ink }]}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  label: { fontFamily: fonts.semibold, fontSize: 16 },
});
