import type { NavRoute, ToEmbed } from "@soroi/map-nav";
import { useKeepAwake } from "expo-keep-awake";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DriveBar } from "~/features/drive/components/DriveBar";
import { ManeuverBanner } from "~/features/drive/components/ManeuverBanner";
import { useDrive } from "~/features/drive/use-drive";
import { useSettings } from "~/features/settings/settings";
import { fonts, useColors } from "~/features/theme/theme";

// The driving screen over the map: next turn on top, arrival and speed at the bottom.
export function DriveView({
  route,
  send,
  onEnd,
}: {
  route: NavRoute;
  send: (message: ToEmbed) => void;
  onEnd: () => void;
}) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { lang } = useSettings();
  const { update, rerouting, gpsError, speedKmh } = useDrive(route, send);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View
        style={[styles.top, { paddingTop: insets.top + 8 }]}
        pointerEvents="box-none"
      >
        <ManeuverBanner update={update} lang={lang} rerouting={rerouting} />
        {gpsError ? (
          <Text style={[styles.error, { backgroundColor: colors.danger }]}>
            {gpsError}
          </Text>
        ) : null}
      </View>
      <View
        style={[styles.bottom, { paddingBottom: insets.bottom + 8 }]}
        pointerEvents="box-none"
      >
        <DriveBar
          update={update}
          lang={lang}
          speedKmh={speedKmh}
          onEnd={onEnd}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: "absolute", left: 12, right: 12, top: 0, gap: 8 },
  bottom: { position: "absolute", left: 12, right: 12, bottom: 0 },
  error: {
    fontFamily: fonts.medium,
    color: "#ffffff",
    padding: 12,
    borderRadius: 12,
    overflow: "hidden",
  },
});
