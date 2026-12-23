import type { Lang, NavUpdate } from "@soroi/map-nav";
import { formatDistance, maneuverText } from "@soroi/map-nav";
import { StyleSheet, Text, View } from "react-native";
import { ManeuverIcon } from "~/features/drive/components/ManeuverIcon";
import { fonts, useColors } from "~/features/theme/theme";

export function ManeuverBanner({
  update,
  lang,
  rerouting,
}: {
  update: NavUpdate | null;
  lang: Lang;
  rerouting: boolean;
}) {
  const colors = useColors();
  const next = update?.next;
  return (
    <View style={[styles.banner, { backgroundColor: colors.drive }]}>
      {next ? (
        <ManeuverIcon type={next.type} size={48} color="#ffffff" />
      ) : null}
      <View style={styles.texts}>
        <Text style={styles.distance}>
          {rerouting
            ? lang === "et"
              ? "Uus teekond…"
              : "New route…"
            : update
              ? formatDistance(update.distanceToNext, lang)
              : "…"}
        </Text>
        <Text style={styles.street} numberOfLines={2}>
          {next
            ? maneuverText(next, lang)
            : lang === "et"
              ? "Ootan GPS-i"
              : "Waiting for GPS"}
        </Text>
      </View>
      {update?.after ? (
        <View style={[styles.afterRow, { backgroundColor: colors.driveDark }]}>
          <Text style={styles.thenText}>{lang === "et" ? "siis" : "then"}</Text>
          <ManeuverIcon type={update.after.type} size={22} color="#ffffff" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 16,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  texts: { flex: 1 },
  distance: {
    fontFamily: fonts.semibold,
    fontSize: 34,
    color: "#ffffff",
    fontVariant: ["tabular-nums"],
  },
  street: {
    fontFamily: fonts.medium,
    fontSize: 19,
    color: "#ffffff",
    marginTop: 2,
  },
  afterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  thenText: { fontFamily: fonts.medium, fontSize: 14, color: "#ffffff" },
});
