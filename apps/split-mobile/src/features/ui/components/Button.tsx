import { ActivityIndicator, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = {
  label: string;
  onPress: () => void;
  kind?: "primary" | "plain" | "danger";
  busy?: boolean;
  disabled?: boolean;
  /** Shares a row with other buttons. */
  grow?: boolean;
};

export function Button({
  label,
  onPress,
  kind = "plain",
  busy = false,
  disabled = false,
  grow = false,
}: Props) {
  const colors = useColors();
  const background =
    kind === "primary"
      ? colors.accent
      : kind === "danger"
        ? colors.delSoft
        : colors.raised;
  const color =
    kind === "primary"
      ? colors.accentInk
      : kind === "danger"
        ? colors.del
        : colors.fg;
  return (
    <PressScale
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
      style={[
        styles.button,
        grow && styles.grow,
        {
          backgroundColor: background,
          borderColor: kind === "plain" ? colors.line : background,
          opacity: busy || disabled ? 0.5 : 1,
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <Text style={[styles.label, { color }]}>{label}</Text>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  grow: { flex: 1 },
  label: { fontFamily: fonts.semibold, fontSize: 15 },
});
