import Constants from "expo-constants";
import { ScrollView, StyleSheet, Text } from "react-native";
import { signOut, useSession } from "~/features/account/session";
import { useBackupStatus } from "~/features/backup/engine";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { confirm } from "~/features/ui/confirm";

export function SettingsScreen() {
  const colors = useColors();
  const { account } = useSession();
  const { waiting } = useBackupStatus();

  async function askSignOut() {
    const message = waiting.length
      ? `${waiting.length === 1 ? "1 photo or video is" : `${waiting.length.toLocaleString("en")} photos and videos are`} not backed up yet. They stay on the phone.`
      : "Your photos stay on this phone and in your library.";
    if (await confirm("Sign out?", message, "Sign out")) await signOut();
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.heading, { color: colors.fg }]}>Settings</Text>
      <Text style={[styles.body, { color: colors.fgMuted }]}>
        Signed in as{" "}
        <Text style={{ color: colors.fg, fontFamily: fonts.semibold }}>
          {account?.email}
        </Text>
      </Text>
      <Button
        label="Sign out"
        kind="danger"
        onPress={() => void askSignOut()}
      />
      <Text style={[styles.footer, { color: colors.fgSubtle }]}>
        Soroi Photos {Constants.expoConfig?.version ?? ""}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 24, gap: 14 },
  heading: { fontFamily: fonts.semibold, fontSize: 20 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  footer: { fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
});
