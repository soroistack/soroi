import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { easeOut, fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

export function EmptyPages({ searching }: { searching: boolean }) {
  const colors = useColors();
  return (
    <Animated.View
      entering={FadeIn.duration(240).easing(easeOut)}
      style={styles.box}
    >
      <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
        <Icon name="page" color={colors.accent} size={26} />
      </View>
      <Text style={[styles.title, { color: colors.fg }]}>
        {searching ? "Nothing found" : "No pages yet"}
      </Text>
      <Text style={[styles.body, { color: colors.fgMuted }]}>
        {searching
          ? "No page has these words."
          : "Start a page with the button below. It stays on this phone."}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", paddingTop: 96, paddingHorizontal: 40, gap: 8 },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  title: { fontFamily: fonts.semibold, fontSize: 17 },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
  },
});
