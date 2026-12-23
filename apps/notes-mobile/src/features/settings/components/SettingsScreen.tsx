import Constants from "expo-constants";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSignOutWaits } from "~/features/account/sign-outs";
import { useConnect } from "~/features/account/use-connect";
import { when } from "~/features/pages/when";
import { disconnect, syncNow, useSyncState } from "~/features/sync/sync-state";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

export function SettingsScreen() {
  const colors = useColors();
  const sync = useSyncState();
  const signOutWaits = useSignOutWaits();
  const { connect, connecting } = useConnect();

  function confirmDisconnect() {
    Alert.alert(
      "Disconnect from Soroi?",
      "Your pages stay on this phone. They stop syncing until you connect again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: () => void disconnect(),
        },
      ],
    );
  }

  const status = sync.running
    ? "Syncing now"
    : sync.error
      ? sync.error
      : sync.lastSync
        ? `Synced ${when(sync.lastSync.toISOString()).toLowerCase() === "now" ? "just now" : when(sync.lastSync.toISOString())}`
        : "Not synced yet";

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.heading, { color: colors.fg }]}>Settings</Text>

      <View style={[styles.card, { backgroundColor: colors.canvas }]}>
        <Text style={[styles.cardTitle, { color: colors.fg }]}>Soroi sync</Text>
        {sync.account && !sync.signedOut ? (
          <>
            <Text style={[styles.body, { color: colors.fgMuted }]}>
              Pages sync with{" "}
              <Text style={{ color: colors.fg, fontFamily: fonts.semibold }}>
                {sync.account.workspace}
              </Text>{" "}
              as {sync.account.email}.
            </Text>
            <Text
              style={[
                styles.status,
                { color: sync.error ? colors.danger : colors.accent },
              ]}
            >
              {status}
            </Text>
            {sync.notes.map((note) => (
              <Text key={note} style={[styles.note, { color: colors.fgMuted }]}>
                {note}
              </Text>
            ))}
            <Button
              label="Sync now"
              busy={sync.running}
              onPress={() => void syncNow()}
            />
            <Button
              label="Disconnect"
              kind="danger"
              onPress={confirmDisconnect}
            />
          </>
        ) : (
          <>
            <Text style={[styles.body, { color: colors.fgMuted }]}>
              {sync.signedOut
                ? "Your Soroi sign-in has expired. Connect again to keep syncing."
                : "Your pages live on this phone. Connect to Soroi to sync them with notes.soroi.dev and your other devices."}
            </Text>
            {signOutWaits ? (
              <Text style={[styles.note, { color: colors.fgMuted }]}>
                This phone is disconnected. Soroi did not answer, so the app
                ends this sign-in on the server at the next connection.
              </Text>
            ) : null}
            <Button
              label="Connect to Soroi"
              kind="primary"
              busy={connecting}
              onPress={() => void connect()}
            />
          </>
        )}
      </View>

      <Text style={[styles.footer, { color: colors.fgSubtle }]}>
        Soroi Notes {Constants.expoConfig?.version ?? ""}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 28, gap: 20 },
  heading: { fontFamily: fonts.display, fontSize: 24 },
  card: {
    borderRadius: radius.panel,
    padding: 16,
    gap: 12,
  },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 17 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  status: { fontFamily: fonts.medium, fontSize: 14 },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  footer: { fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
});
