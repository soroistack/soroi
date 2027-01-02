import { useState } from "react";
import Constants from "expo-constants";
import { Linking, ScrollView, StyleSheet, Text } from "react-native";
import { signOut, useSession } from "~/features/account/session";
import { useConnect } from "~/features/account/use-connect";
import { useChat } from "~/features/chat/store";
import { timeLabel } from "~/features/clock/format";
import { usePushState } from "~/features/push/push-state";
import { useSyncStatus } from "~/features/sync/status";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Card } from "~/features/ui/components/Card";

const PUSH = {
  on: "This phone tells you when someone mentions you or writes to you.",
  denied: "Notifications are off for Chat in the phone's settings.",
  unavailable: "This build of the app cannot get notifications.",
  unknown: "Notifications start when the phone is online.",
};

export function SettingsScreen() {
  const colors = useColors();
  const { account } = useSession();
  const { lastSync } = useSyncStatus();
  const push = usePushState();
  const waiting = useChat((state) => state.outbox.length);
  const { connect, connecting, error } = useConnect();
  const [armed, setArmed] = useState<"switch" | "out" | null>(null);
  const strong = { color: colors.fg, fontFamily: fonts.semibold };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.heading, { color: colors.fg }]}>Settings</Text>
      <Card title="Soroi account">
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Signed in as <Text style={strong}>{account?.email}</Text> in{" "}
          <Text style={strong}>{account?.workspace}</Text>.
        </Text>
        <Text style={[styles.note, { color: colors.fgSubtle }]}>
          {lastSync
            ? `Last synced at ${timeLabel(new Date(lastSync).toISOString())}. `
            : "Not synced yet. "}
          Your messages stay on Soroi. Signing out deletes the copy on this
          phone.
        </Text>
        {waiting ? (
          <Text style={[styles.note, { color: colors.del }]}>
            {waiting === 1 ? "1 message is" : `${waiting} messages are`} not
            sent yet. Signing out or switching the workspace deletes{" "}
            {waiting === 1 ? "it" : "them"}.
          </Text>
        ) : null}
        {error ? (
          <Text style={[styles.note, { color: colors.del }]}>{error}</Text>
        ) : null}
        <Button
          label={
            armed === "switch" ? "Tap again to switch" : "Switch workspace"
          }
          busy={connecting}
          onPress={() => {
            if (waiting && armed !== "switch") return setArmed("switch");
            setArmed(null);
            void connect();
          }}
        />
        <Button
          label={armed === "out" ? "Tap again to sign out" : "Sign out"}
          kind="danger"
          onPress={() => (armed === "out" ? void signOut() : setArmed("out"))}
        />
      </Card>
      <Card title="Notifications">
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          {PUSH[push]}
        </Text>
        {push === "denied" ? (
          <Button
            label="Open the phone's settings"
            onPress={() => void Linking.openSettings()}
          />
        ) : null}
      </Card>
      <Text style={[styles.footer, { color: colors.fgSubtle }]}>
        Soroi Chat {Constants.expoConfig?.version ?? ""}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 24, gap: 12 },
  heading: { fontFamily: fonts.semibold, fontSize: 20 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  footer: { fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
});
