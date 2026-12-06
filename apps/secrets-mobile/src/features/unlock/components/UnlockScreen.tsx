import { useEffect, useRef, useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "~/features/account/session";
import { fastKdf } from "~/features/crypto/kdf";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Field } from "~/features/ui/components/Field";
import { PASSWORD_REASONS } from "~/features/unlock/policy";
import {
  unlockWithBiometrics,
  unlockWithPassword,
  useVault,
} from "~/features/vault/vault-state";

const LOGO = require("../../../../assets/icon.png");

export function UnlockScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const vault = useVault();
  const { account } = useSession();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const biometrics = vault.status === "locked" && vault.biometrics;
  const reason = vault.status === "locked" ? vault.reason : null;
  const asked = useRef(false);

  // Offer Face ID or the fingerprint right away, once per visit of this screen.
  useEffect(() => {
    if (biometrics && !asked.current) {
      asked.current = true;
      void unlockWithBiometrics();
    }
  }, [biometrics]);

  async function submit() {
    if (!password) return;
    setBusy(true);
    setError(undefined);
    try {
      await unlockWithPassword(password);
      setPassword("");
    } catch (e) {
      void notificationAsync(NotificationFeedbackType.Error);
      setError(e instanceof Error ? e.message : "Could not unlock.");
    } finally {
      setBusy(false);
    }
  }

  const biometricLabel =
    Platform.OS === "ios" ? "Unlock with Face ID" : "Unlock with fingerprint";

  return (
    <KeyboardAwareScrollView
      contentContainerStyle={[
        styles.screen,
        { paddingTop: insets.top + 64, paddingBottom: insets.bottom + 24 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.intro}>
        <Image source={LOGO} style={styles.logo} />
        <Text style={[styles.title, { color: colors.fg }]}>
          Secrets is locked
        </Text>
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          {reason
            ? PASSWORD_REASONS[reason]
            : `Signed in as ${account?.email ?? ""}.`}
        </Text>
      </View>
      <View style={styles.form}>
        {biometrics ? (
          <Button
            label={biometricLabel}
            kind="primary"
            onPress={() => void unlockWithBiometrics()}
          />
        ) : null}
        <Field
          label="Master password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setError(undefined);
          }}
          secureTextEntry
          autoComplete="off"
          importantForAutofill="no"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          autoFocus={!biometrics}
          onSubmitEditing={() => void submit()}
          error={error}
          hint={
            fastKdf
              ? undefined
              : "Expo Go has no native Argon2. Unlocking takes about a minute here."
          }
        />
        <Button
          label="Unlock"
          kind={biometrics ? "plain" : "primary"}
          busy={busy}
          disabled={!password}
          onPress={() => void submit()}
        />
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 24, gap: 32 },
  intro: { gap: 10 },
  logo: { width: 48, height: 48, borderRadius: radius.panel, marginBottom: 8 },
  title: { fontFamily: fonts.semibold, fontSize: 24 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  form: { gap: 12 },
});
