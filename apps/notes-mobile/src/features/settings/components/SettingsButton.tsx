import { ActivityIndicator, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = {
  label: string;
  onPress: () => void;
  kind?: "primary" | "plain" | "danger";
  busy?: boolean;
};

export function SettingsButton({
  label,
  onPress,
  kind = "plain",
  busy = false,
}: Props) {
  const colors = useColors();
  const background = kind === "primary" ? colors.accent : colors.raised;
  const color =
    kind === "primary"
      ? colors.accentInk
      : kind === "danger"
        ? colors.danger
        : colors.fg;
  return (
    <PressScale
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: background, opacity: busy ? 0.7 : 1 },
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
    height: 50,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontFamily: fonts.semibold, fontSize: 16 },
});
