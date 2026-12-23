import type { ParkingLot } from "~/features/api/api";
import { formatDistance } from "@soroi/map-nav";
import { StyleSheet, Text, View } from "react-native";
import { useSettings } from "~/features/settings/settings";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

const KIND_LABELS: Record<string, string> = {
  surface: "Open lot",
  "multi-storey": "Parking garage",
  underground: "Underground",
  street_side: "Street side",
  lane: "On street",
  rooftop: "Rooftop",
};
const PARKING_BLUE = "#3a6fd8";

export function ParkingRow({
  lot,
  selected,
  walkMinutes,
  onPress,
}: {
  lot: ParkingLot;
  selected: boolean;
  walkMinutes: number;
  onPress: () => void;
}) {
  const colors = useColors();
  const { lang } = useSettings();
  const kind = KIND_LABELS[lot.kind] ?? "Parking";
  const details = [
    lot.name ? kind : "",
    lot.fee === "yes" ? "paid" : lot.fee === "no" ? "free" : "",
    lot.capacity ? `${lot.capacity} spaces` : "",
    lot.customersOnly ? "customers only" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <PressScale
      onPress={onPress}
      accessibilityState={{ selected }}
      style={[
        styles.row,
        { backgroundColor: selected ? colors.accentSoft : colors.raised },
      ]}
    >
      <View style={styles.badge}>
        <Text style={styles.badgeText}>P</Text>
      </View>
      <View style={styles.texts}>
        <Text style={[styles.name, { color: colors.fg }]} numberOfLines={1}>
          {lot.name || kind}
        </Text>
        <Text
          style={[styles.detail, { color: colors.fgMuted }]}
          numberOfLines={1}
        >
          {details || "No details"}
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={[styles.walk, { color: colors.fg }]}>
          {walkMinutes} min walk
        </Text>
        <Text style={[styles.detail, { color: colors.fgSubtle }]}>
          {formatDistance(lot.distance, lang)}
        </Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  badge: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: PARKING_BLUE,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#ffffff", fontFamily: fonts.semibold, fontSize: 14 },
  texts: { flex: 1 },
  name: { fontFamily: fonts.medium, fontSize: 15 },
  detail: { fontFamily: fonts.body, fontSize: 13, marginTop: 1 },
  right: { alignItems: "flex-end" },
  walk: {
    fontFamily: fonts.medium,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
});
