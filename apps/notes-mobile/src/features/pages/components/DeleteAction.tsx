import type { SharedValue } from "react-native-reanimated";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** The red delete area behind a page row. Hidden at rest, so it never shows past the card edges. */
export function DeleteAction({ progress }: { progress: SharedValue<number> }) {
  const colors = useColors();
  const shown = useAnimatedStyle(() => ({
    opacity: progress.value > 0.01 ? 1 : 0,
  }));
  return (
    <Animated.View
      style={[styles.delete, { backgroundColor: colors.danger }, shown]}
    >
      <Icon name="trash" color="#ffffff" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  delete: { width: 88, alignItems: "center", justifyContent: "center" },
});
