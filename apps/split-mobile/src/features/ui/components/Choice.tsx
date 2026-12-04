import { selectionAsync } from "expo-haptics";
import { Pressable, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";

/** A person, currency or day to pick. Several sit in a wrapping row. */
export function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        void selectionAsync();
        onPress();
      }}
      style={[
        styles.choice,
        selected
          ? { backgroundColor: colors.accentSoft, borderColor: colors.accent }
          : { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      <Text
        style={[styles.label, { color: selected ? colors.fg : colors.fgMuted }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choice: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius.chip,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontFamily: fonts.medium, fontSize: 15 },
});
