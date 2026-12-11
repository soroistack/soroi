import type { TravelMode } from "@soroi/map-nav";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

const MODES = [
  { mode: "car", icon: "car" },
  { mode: "bike", icon: "bike" },
  { mode: "foot", icon: "walk" },
] as const;

export function ModePills({
  value,
  onChange,
}: {
  value: TravelMode;
  onChange: (mode: TravelMode) => void;
}) {
  const colors = useColors();
  return (
    <View style={[styles.row, { backgroundColor: colors.raised }]}>
      {MODES.map(({ mode, icon }) => (
        <PressScale
          key={mode}
          onPress={() => onChange(mode)}
          accessibilityLabel={mode}
          style={[
            styles.pill,
            value === mode && { backgroundColor: colors.surface },
          ]}
        >
          <MaterialCommunityIcons
            name={icon}
            size={22}
            color={value === mode ? colors.accent : colors.fgMuted}
          />
        </PressScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", borderRadius: 14, padding: 4, gap: 4 },
  pill: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
