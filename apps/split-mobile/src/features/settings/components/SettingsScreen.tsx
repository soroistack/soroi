import Constants from "expo-constants";
import { router } from "expo-router";
import { Alert, StyleSheet, Text } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { signOut, useSession } from "~/features/account/session";
import { FeedbackForm } from "~/features/feedback/components/FeedbackForm";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Card } from "~/features/ui/components/Card";

export function SettingsScreen() {
  const colors = useColors();
  const { account } = useSession();

  function confirmSignOut() {
    Alert.alert(
      "Sign out?",
      "Your groups stay on Soroi. Sign in again to see them on this phone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: () => void signOut(),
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
      <Card title="Payment details">
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Your IBAN or payment links, so people in your groups can pay you back.
        </Text>
        <Button
          label="Payment details"
          onPress={() => {
            router.back();
            router.push("/payment-details");
          }}
        />
      </Card>
      <Card title="Soroi account">
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Signed in as{" "}
          <Text style={{ color: colors.fg, fontFamily: fonts.semibold }}>
            {account?.email}
          </Text>
          .
        </Text>
        <Text style={[styles.note, { color: colors.fgSubtle }]}>
          Signing out deletes this phone&apos;s access key from the phone.
        </Text>
        <Button label="Sign out" kind="danger" onPress={confirmSignOut} />
      </Card>
      <Card title="Feedback">
        <FeedbackForm />
      </Card>
      <Text style={[styles.footer, { color: colors.fgSubtle }]}>
        Soroi Split {Constants.expoConfig?.version ?? ""}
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
