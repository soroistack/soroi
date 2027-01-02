import type { ReactNode } from "react";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";

/** The top of every screen but the first: back, a title and an optional line under it. */
export function ScreenHeader({
  title,
  subtitle,
  leading,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <HeaderButton
        icon="back"
        label="Back"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
      />
      {leading}
      <View style={styles.text}>
        <Text
          numberOfLines={1}
          accessibilityRole="header"
          style={[styles.title, { color: colors.fg }]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={[styles.subtitle, { color: colors.fgMuted }]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 8,
    paddingRight: 16,
    paddingBottom: 8,
  },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.semibold, fontSize: 17 },
  subtitle: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
});
