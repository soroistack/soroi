import { Feather } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function MapFabs({ onLocate }: { onLocate: () => void }) {
  const colors = useColors();
  const fab = [
    styles.fab,
    { backgroundColor: colors.surface, borderColor: colors.line },
  ];
  return (
    <View style={styles.column}>
      <PressScale
        onPress={onLocate}
        style={fab}
        accessibilityLabel="My location"
      >
        <Feather name="crosshair" size={22} color={colors.fgMuted} />
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: 10 },
  fab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
});
