import { router } from "expo-router";
import { Linking, StyleSheet, Text, View } from "react-native";
import {
  askRollAccess,
  phoneAsksBeforeDelete,
} from "~/features/backup/camera-roll";
import { NetworkChoice } from "~/features/backup/components/NetworkChoice";
import { useBackupStatus } from "~/features/backup/engine";
import { backUpNow, chooseBackup } from "~/features/backup/loop";
import { headline } from "~/features/backup/plan";
import { useBackupSettings } from "~/features/backup/settings";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { SwitchRow } from "~/features/ui/components/SwitchRow";

// The system asks once. After a "no" only its settings can change the answer.
async function giveAccess() {
  if ((await askRollAccess()) === "none") await Linking.openSettings();
  else await chooseBackup({});
}

/** What the backup does, and the choices, over the list of waiting items. */
export function BackupControls() {
  const colors = useColors();
  const { phase, total, waiting, refused, message, limited } =
    useBackupStatus();
  const { auto, wifiOnly } = useBackupSettings();
  const backedUp = total - waiting.length - refused.length;
  const busy = phase === "uploading" || phase === "scanning";
  return (
    <View style={styles.controls}>
      <View style={styles.status}>
        <Text style={[styles.headline, { color: colors.fg }]}>
          {headline(phase, waiting.length)}
        </Text>
        {phase === "no-permission" ? null : (
          <Text style={[styles.detail, { color: colors.fgMuted }]}>
            {backedUp.toLocaleString("en")} of {total.toLocaleString("en")}{" "}
            photos and videos on this phone are backed up.
          </Text>
        )}
        {message && phase !== "waiting-wifi" ? (
          <Text style={[styles.detail, { color: colors.del }]}>{message}</Text>
        ) : null}
        {limited ? (
          <Text style={[styles.detail, { color: colors.fgMuted }]}>
            You gave access to some photos only. The others are not backed up.
          </Text>
        ) : null}
      </View>
      {phase === "no-permission" ? (
        <Button
          label="Give access to photos"
          kind="primary"
          onPress={() => void giveAccess()}
        />
      ) : null}
      {limited ? (
        <Button
          label="Change in phone settings"
          onPress={() => void Linking.openSettings()}
        />
      ) : null}
      <SwitchRow
        label="Back up new photos and videos"
        value={auto}
        onChange={(next) => void chooseBackup({ auto: next })}
      />
      <NetworkChoice
        wifiOnly={wifiOnly}
        onChange={(next) => void chooseBackup({ wifiOnly: next })}
      />
      <View style={styles.actions}>
        <Button
          grow
          label="Back up now"
          disabled={busy || phase === "no-permission" || !waiting.length}
          onPress={() => void backUpNow()}
        />
        {phoneAsksBeforeDelete ? (
          <Button
            grow
            label="Free up space"
            onPress={() => router.push("/free-up")}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: 16, paddingBottom: 8, gap: 14 },
  status: { gap: 6 },
  headline: { fontFamily: fonts.semibold, fontSize: 20 },
  detail: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", gap: 10 },
});
