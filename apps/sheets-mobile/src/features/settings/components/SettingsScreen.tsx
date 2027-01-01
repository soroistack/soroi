import Constants from "expo-constants";
import { Alert, StyleSheet, Text } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { signOut, useSession } from "~/features/account/session";
import { useConnect } from "~/features/account/use-connect";
import { FeedbackForm } from "~/features/feedback/components/FeedbackForm";
import { useBooks } from "~/features/store/books";
import { useSyncStatus } from "~/features/sync/engine";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Card } from "~/features/ui/components/Card";

export function SettingsScreen() {
  const colors = useColors();
  const { account } = useSession();
  const books = useBooks();
  const status = useSyncStatus();
  const { connect, connecting } = useConnect();
  const pending = books.filter((book) => book.sync.dirty).length;

  function confirm(then?: () => void) {
    Alert.alert(
      "Sign out?",
      pending
        ? `${pending} ${pending === 1 ? "sheet has" : "sheets have"} changes that have not reached Sheets yet. They will be lost.`
        : "Your sheets stay on Soroi. Sign in again to see them on this phone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: () => void signOut().then(then),
        },
      ],
    );
  }

  return (
    <KeyboardAwareScrollView
      bottomOffset={24}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.heading, { color: colors.fg }]}>Settings</Text>
      <Card title="Soroi account">
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Signed in as{" "}
          <Text style={{ color: colors.fg, fontFamily: fonts.semibold }}>
            {account?.email}
          </Text>{" "}
          in{" "}
          <Text style={{ color: colors.fg, fontFamily: fonts.semibold }}>
            {account?.workspace}
          </Text>
          .
        </Text>
        <Text style={[styles.note, { color: colors.fgSubtle }]}>
          {status.lastSync
            ? `Last synced at ${new Date(status.lastSync).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`
            : "Not synced yet."}{" "}
          Signing out deletes this phone&apos;s access key and its copy of your
          sheets.
        </Text>
        <Button
          label="Switch workspace"
          busy={connecting}
          onPress={() => confirm(() => void connect())}
        />
        <Button label="Sign out" kind="danger" onPress={() => confirm()} />
      </Card>
      <Card title="Feedback">
        <FeedbackForm />
      </Card>
      <Text style={[styles.footer, { color: colors.fgSubtle }]}>
        Soroi Sheets {Constants.expoConfig?.version ?? ""}
      </Text>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 24, gap: 12 },
  heading: { fontFamily: fonts.semibold, fontSize: 20 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  footer: { fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
});
