import type { IconName } from "~/features/ui/components/Icon";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { StyleSheet } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { easeOut, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = {
  icon: IconName;
  label: string;
  onPress: () => void;
  bottom: number;
};

/** A round button in the bottom corner of the page, like dictate or add a photo. */
export function RoundButton({ icon, label, onPress, bottom }: Props) {
  const colors = useColors();
  return (
    <Animated.View
      entering={FadeIn.duration(160).easing(easeOut)}
      exiting={FadeOut.duration(120)}
      style={[styles.place, { bottom }]}
    >
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => {
          void impactAsync(ImpactFeedbackStyle.Light);
          onPress();
        }}
        style={[styles.button, { backgroundColor: colors.accent }]}
      >
        <Icon name={icon} color={colors.accentInk} size={24} />
      </PressScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: { position: "absolute", right: 20 },
  button: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
});
