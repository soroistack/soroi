import type { Place } from "~/features/api/api";
import { Feather } from "@expo/vector-icons";
import { formatDistance } from "@soroi/map-nav";
import { StyleSheet, Text, View } from "react-native";
import { useSettings } from "~/features/settings/settings";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function ResultRow({
  place,
  onPress,
}: {
  place: Place;
  onPress: () => void;
}) {
  const colors = useColors();
  const { lang } = useSettings();
  const detail = [place.kind === "address" ? "" : place.address, place.area]
    .filter(Boolean)
    .join(", ");
  return (
    <PressScale
      onPress={onPress}
      style={[styles.row, { borderColor: colors.line }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.raised }]}>
        <Feather name="map-pin" size={18} color={colors.fgMuted} />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.name, { color: colors.fg }]} numberOfLines={1}>
          {place.name}
        </Text>
        {detail ? (
          <Text
            style={[styles.detail, { color: colors.fgMuted }]}
            numberOfLines={1}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      {place.distance !== undefined ? (
        <Text style={[styles.distance, { color: colors.fgSubtle }]}>
          {formatDistance(place.distance, lang)}
        </Text>
      ) : null}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  texts: { flex: 1 },
  name: { fontFamily: fonts.medium, fontSize: 16 },
  detail: { fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
  distance: {
    fontFamily: fonts.body,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
});
