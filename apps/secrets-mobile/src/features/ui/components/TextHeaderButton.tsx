import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";

export function TextHeaderButton({
  label,
  onPress,
  strong = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  strong?: boolean;
  busy?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.5 }]}
    >
      {busy ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <Text
          style={[
            styles.label,
            { color: strong ? colors.accent : colors.fgMuted },
            strong && { fontFamily: fonts.semibold },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 44,
    height: 36,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  label: { fontFamily: fonts.body, fontSize: 16 },
});
