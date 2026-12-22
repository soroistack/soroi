import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { askRollAccess } from "~/features/backup/camera-roll";
import { NetworkChoice } from "~/features/backup/components/NetworkChoice";
import { chooseBackup } from "~/features/backup/loop";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

/** Shown once after sign-in. Nothing uploads before the person has answered. */
export function SetupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [wifiOnly, setWifiOnly] = useState(true);

  async function turnOn() {
    await askRollAccess();
    await chooseBackup({ auto: true, wifiOnly });
  }

  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.fg }]}>
          Back up this phone
        </Text>
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Photos sends the original files of your photos and videos to your
          Soroi library. It skips what is already there, and changes nothing on
          the phone.
        </Text>
      </View>
      <View style={styles.actions}>
        <NetworkChoice wifiOnly={wifiOnly} onChange={setWifiOnly} />
        <Text style={[styles.note, { color: colors.fgMuted }]}>
          {wifiOnly
            ? "Uploads wait until the phone is on Wi-Fi."
            : "Uploads also use mobile data. Videos can use a lot of it."}
        </Text>
        <Button
          label="Turn on backup"
          kind="primary"
          onPress={() => void turnOn()}
        />
        <Button
          label="Not now"
          onPress={() => void chooseBackup({ auto: false, wifiOnly })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24, justifyContent: "space-between" },
  text: { gap: 14 },
  title: { fontFamily: fonts.semibold, fontSize: 28 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  actions: { gap: 12 },
  note: { fontFamily: fonts.body, fontSize: 13, marginBottom: 12 },
});
