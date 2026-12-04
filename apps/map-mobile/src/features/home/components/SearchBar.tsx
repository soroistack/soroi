import { Feather } from "@expo/vector-icons";
import { StyleSheet, Text } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function SearchBar({
  onPress,
  onSettings,
}: {
  onPress: () => void;
  onSettings: () => void;
}) {
  const colors = useColors();
  return (
    <PressScale
      onPress={onPress}
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      <Feather name="search" size={20} color={colors.fgSubtle} />
      <Text style={[styles.text, { color: colors.fgSubtle }]}>
        Search places and addresses
      </Text>
      <PressScale
        onPress={onSettings}
        hitSlop={10}
        accessibilityLabel="Settings"
      >
        <Feather name="settings" size={20} color={colors.fgMuted} />
      </PressScale>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: 54,
    borderRadius: 27,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: { flex: 1, fontFamily: fonts.body, fontSize: 16 },
});
