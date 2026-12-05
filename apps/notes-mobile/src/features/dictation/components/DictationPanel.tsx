import { useEffect } from "react";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { easeOut, fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { heard: string; onStop: () => void; bottom: number };

/** Shows what the phone hears while dictation runs. Stop puts the text on the page. */
export function DictationPanel({ heard, onStop, bottom }: Props) {
  const colors = useColors();
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(0.35, { duration: 700 }), -1, true);
    return () => cancelAnimation(pulse);
  }, [pulse]);
  const dot = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View
      entering={FadeInDown.duration(220).easing(easeOut)}
      exiting={FadeOutDown.duration(160)}
      style={[
        styles.panel,
        { backgroundColor: colors.raised, marginBottom: bottom },
      ]}
    >
      <View style={styles.head}>
        <Animated.View
          style={[styles.dot, { backgroundColor: colors.danger }, dot]}
        />
        <Text style={[styles.label, { color: colors.fgMuted }]}>Listening</Text>
      </View>
      <Text
        numberOfLines={4}
        style={[styles.heard, { color: heard ? colors.fg : colors.fgSubtle }]}
      >
        {heard || "Speak now. The text goes to the end of the page."}
      </Text>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel="Stop dictation"
        onPress={() => {
          void impactAsync(ImpactFeedbackStyle.Light);
          onStop();
        }}
        style={[styles.stop, { backgroundColor: colors.accent }]}
      >
        <Icon name="stop" color={colors.accentInk} size={18} />
        <Text style={[styles.stopText, { color: colors.accentInk }]}>Stop</Text>
      </PressScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginHorizontal: 12,
    padding: 16,
    borderRadius: radius.panel,
    gap: 10,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  heard: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25 },
  stop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 44,
    borderRadius: radius.control,
  },
  stopText: { fontFamily: fonts.semibold, fontSize: 16 },
});
