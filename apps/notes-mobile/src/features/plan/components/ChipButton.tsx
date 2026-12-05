import { selectionAsync } from "expo-haptics";
import { StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { label: string; onPress: () => void };

export function ChipButton({ label, onPress }: Props) {
  const colors = useColors();
  return (
    <PressScale
      accessibilityRole="button"
      onPress={() => {
        void selectionAsync();
        onPress();
      }}
      style={[styles.chip, { backgroundColor: colors.raised }]}
    >
      <Text style={[styles.text, { color: colors.accent }]}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.control,
  },
  text: { fontFamily: fonts.medium, fontSize: 15 },
});
