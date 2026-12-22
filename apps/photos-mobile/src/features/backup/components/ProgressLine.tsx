import { StyleSheet, View } from "react-native";
import { useColors } from "~/features/theme/theme";

export function ProgressLine({ value }: { value: number }) {
  const colors = useColors();
  return (
    <View style={[styles.track, { backgroundColor: colors.raised }]}>
      <View
        style={[
          styles.fill,
          {
            backgroundColor: colors.accent,
            width: `${Math.min(100, Math.max(0, value * 100))}%`,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 3, borderRadius: 2, overflow: "hidden" },
  fill: { height: 3 },
});
