import type { Lang, NavUpdate } from "@soroi/map-nav";
import { Feather } from "@expo/vector-icons";
import { formatDistance, formatDuration } from "@soroi/map-nav";
import { StyleSheet, Text, View } from "react-native";
import { SpeedLimitSign } from "~/features/drive/components/SpeedLimitSign";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function DriveBar({
  update,
  lang,
  speedKmh,
  onEnd,
}: {
  update: NavUpdate | null;
  lang: Lang;
  speedKmh: number | null;
  onEnd: () => void;
}) {
  const colors = useColors();
  const arrival = update
    ? new Date(Date.now() + update.remainingDuration * 1000)
    : null;
  const limit = update?.speedLimit ?? null;
  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      {limit ? (
        <SpeedLimitSign
          kmh={limit}
          over={speedKmh !== null && speedKmh > limit + 3}
        />
      ) : null}
      <View style={styles.middle}>
        <Text style={[styles.arrival, { color: colors.fg }]}>
          {arrival
            ? arrival.toLocaleTimeString(lang === "et" ? "et-EE" : "en-GB", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "–"}
        </Text>
        <Text style={[styles.rest, { color: colors.fgMuted }]}>
          {update
            ? update.arrived
              ? lang === "et"
                ? "Oled kohal"
                : "You have arrived"
              : `${formatDuration(update.remainingDuration, lang)} · ${formatDistance(update.remainingDistance, lang)}`
            : ""}
        </Text>
      </View>
      {update?.camera ? (
        <View style={[styles.camera, { backgroundColor: colors.raised }]}>
          <Feather name="camera" size={16} color={colors.fg} />
          <Text style={[styles.cameraText, { color: colors.fg }]}>
            {formatDistance(update.camera.distance, lang)}
          </Text>
        </View>
      ) : null}
      <PressScale
        onPress={onEnd}
        style={[styles.end, { backgroundColor: colors.danger }]}
        accessibilityLabel="End"
      >
        <Feather name="x" size={24} color="#ffffff" />
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -2 },
    elevation: 8,
  },
  middle: { flex: 1 },
  arrival: {
    fontFamily: fonts.semibold,
    fontSize: 24,
    fontVariant: ["tabular-nums"],
  },
  rest: {
    fontFamily: fonts.body,
    fontSize: 15,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  camera: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  cameraText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
  end: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
});
