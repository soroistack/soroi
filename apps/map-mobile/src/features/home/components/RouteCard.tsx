import type { NavRoute } from "@soroi/map-nav";
import { formatDistance, formatDuration } from "@soroi/map-nav";
import { StyleSheet, Text, View } from "react-native";
import { useSettings } from "~/features/settings/settings";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function RouteCard({
  route,
  selected,
  onPress,
}: {
  route: NavRoute;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const { lang } = useSettings();
  const delay = route.duration - route.durationFreeFlow;
  const via = route.maneuvers
    .filter((m) => m.street)
    .sort((a, b) => b.distance - a.distance)[0]?.street;
  return (
    <PressScale
      onPress={onPress}
      style={[
        styles.card,
        {
          borderColor: selected ? colors.accent : colors.line,
          backgroundColor: selected ? colors.accentSoft : "transparent",
        },
      ]}
    >
      <View style={styles.left}>
        <Text
          style={[
            styles.time,
            { color: delay >= 300 ? colors.danger : colors.fg },
          ]}
        >
          {formatDuration(route.duration, lang)}
        </Text>
        <Text
          style={[styles.meta, { color: colors.fgMuted }]}
          numberOfLines={1}
        >
          {formatDistance(route.distance, lang)}
          {via ? ` · ${via}` : ""}
        </Text>
      </View>
      {delay >= 60 ? (
        <Text style={[styles.delay, { color: colors.danger }]}>
          +{formatDuration(delay, lang)}
        </Text>
      ) : null}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  left: { flex: 1 },
  time: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    fontVariant: ["tabular-nums"],
  },
  meta: { fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
  delay: {
    fontFamily: fonts.medium,
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
});
