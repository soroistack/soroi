import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signOut } from "~/features/account/session";
import { PairPanel } from "~/features/devices/components/PairPanel";
import { SecretKeyForm } from "~/features/devices/components/SecretKeyForm";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Segmented } from "~/features/ui/components/Segmented";

const MODES = [
  ["qr", "Another device"],
  ["key", "Recovery kit"],
] as const;

/** A new phone needs the secret key once. It gets it from a trusted device by QR, or from the recovery kit. */
export function AddPhoneScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<(typeof MODES)[number][0]>("qr");

  return (
    <KeyboardAwareScrollView
      contentContainerStyle={[
        styles.screen,
        { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.intro}>
        <Text style={[styles.title, { color: colors.fg }]}>Add this phone</Text>
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Your vault opens with your master password and your secret key. This
          phone needs the secret key once.
        </Text>
      </View>
      <Segmented options={MODES} value={mode} onChange={setMode} />
      {mode === "qr" ? <PairPanel /> : <SecretKeyForm />}
      <Button label="Sign out" kind="danger" onPress={() => void signOut()} />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 24, gap: 24 },
  intro: { gap: 10 },
  title: { fontFamily: fonts.semibold, fontSize: 24 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
});
