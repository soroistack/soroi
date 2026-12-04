import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import { easeOut, fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

/** Shows while the cursor sits on a page link, so the link can be opened from the editor. */
export function OpenLinkChip({ id, title }: { id: string; title: string }) {
  const colors = useColors();
  return (
    <Animated.View
      entering={FadeInDown.duration(180).easing(easeOut)}
      exiting={FadeOut.duration(120)}
      style={styles.wrap}
    >
      <PressScale
        onPress={() => router.push({ pathname: "/page/[id]", params: { id } })}
        style={[styles.chip, { backgroundColor: colors.accentSoft }]}
        accessibilityRole="link"
      >
        <Icon name="page" color={colors.accent} size={15} />
        <Text
          numberOfLines={1}
          style={[styles.label, { color: colors.accent }]}
        >
          Open {title || "Untitled"}
        </Text>
      </PressScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingBottom: 8, alignItems: "flex-start" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: radius.control,
  },
  label: { fontFamily: fonts.semibold, fontSize: 14, maxWidth: 260 },
});
