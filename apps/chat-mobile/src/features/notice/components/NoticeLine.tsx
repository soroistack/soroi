import { StyleSheet, Text } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNotice } from "~/features/notice/notice";
import { easeOut, fonts, radius, useColors } from "~/features/theme/theme";

export function NoticeLine() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const notice = useNotice();
  if (!notice) return null;
  return (
    <Animated.View
      key={notice}
      entering={FadeInUp.duration(200).easing(easeOut)}
      exiting={FadeOutUp.duration(150)}
      accessibilityLiveRegion="polite"
      style={[styles.line, { top: insets.top + 8, backgroundColor: colors.fg }]}
    >
      <Text style={[styles.text, { color: colors.canvas }]}>{notice}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  line: {
    position: "absolute",
    left: 16,
    right: 16,
    pointerEvents: "none",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.panel,
  },
  text: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
});
