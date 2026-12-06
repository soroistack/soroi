import type { ReactNode } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useColors } from "~/features/theme/theme";

const LOGO = require("../../../../assets/icon.png");

/** The logo, the app name and the workspace, as on top of the Soroi Desktop windows. */
export function AppHeader({
  subtitle,
  actions,
}: {
  subtitle?: string;
  actions?: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <Image source={LOGO} style={styles.logo} />
      <Text style={[styles.name, { color: colors.fg }]}>Calendar</Text>
      {subtitle ? (
        <Text
          numberOfLines={1}
          style={[styles.subtitle, { color: colors.fgSubtle }]}
        >
          {subtitle}
        </Text>
      ) : null}
      <View style={styles.actions}>{actions}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  logo: { width: 24, height: 24, borderRadius: 6 },
  name: { fontFamily: fonts.semibold, fontSize: 17 },
  subtitle: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13 },
  actions: { marginLeft: "auto", flexDirection: "row", gap: 2 },
});
