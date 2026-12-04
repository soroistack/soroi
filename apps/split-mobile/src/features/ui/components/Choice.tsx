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
          ? { backgroundColor: colors.accent, borderColor: colors.accent }
          : { backgroundColor: colors.surface, borderColor: colors.lineStrong },
      ]}
    >
      <Text
        style={[
          styles.label,
          { color: selected ? colors.accentInk : colors.fg },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choice: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontFamily: fonts.medium, fontSize: 15 },
});
