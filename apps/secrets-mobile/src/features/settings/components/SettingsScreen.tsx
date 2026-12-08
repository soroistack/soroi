import { router } from "expo-router";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signOut, useSession } from "~/features/account/session";
import { autofillSupported } from "~/features/autofill/autofill";
import { SwitchRow } from "~/features/settings/components/SwitchRow";
import { useSettings } from "~/features/settings/use-settings";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { SectionLabel } from "~/features/ui/components/SectionLabel";
import { lock, sync, useVault } from "~/features/vault/vault-state";

import { secretsNative } from "../../../../modules/secrets-native";

export function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { account } = useSession();
  const vault = useVault();
  const settings = useSettings();
  const ios = Platform.OS === "ios";

  function confirmSignOut() {
    const pending = vault.items.filter((item) => item.pending).length;
    Alert.alert(
      "Sign out?",
      `This removes your vault keys and the encrypted copy from this phone.${
        pending
          ? ` ${pending} unsent change${pending === 1 ? " is" : "s are"} lost.`
          : ""
      } Your vaults stay on your other devices.`,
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
    <ScrollView
      contentContainerStyle={[
        styles.screen,
        { paddingBottom: insets.bottom + 24 },
      ]}
    >
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.fg }]}>Settings</Text>
        <HeaderButton
          icon="close"
          label="Close"
          onPress={() => router.back()}
        />
      </View>

      <Text style={[styles.meta, { color: colors.fgMuted }]}>
        {account?.email}
        {account?.workspace ? `, ${account.workspace}` : ""}
      </Text>

      <SectionLabel label="Unlock" />
      {settings.biometricsAvailable ? (
        <SwitchRow
          label={ios ? "Unlock with Face ID" : "Unlock with fingerprint"}
          description="The master password is still needed after a restart and every 14 days."
          value={settings.biometrics}
          onChange={(on) => void settings.toggleBiometrics(on)}
        />
      ) : (
        <Text style={[styles.meta, { color: colors.fgSubtle }]}>
          Set up {ios ? "Face ID" : "a fingerprint"} on this phone to unlock
          without the master password.
        </Text>
      )}
      <Button
        label="Lock now"
        onPress={() => {
          router.back();
          lock();
        }}
      />

      {autofillSupported ? (
        <>
          <SectionLabel label="Autofill" />
          <SwitchRow
            label="Fill passwords"
            description={
              ios
                ? "Tap a login field, then pick Secrets above the keyboard. Each fill asks for Face ID."
                : "Tap a login field, then pick Fill from Secrets. Each fill asks for your fingerprint."
            }
            value={settings.autofill}
            onChange={(on) => void settings.toggleAutofill(on)}
          />
          {settings.autofill && !settings.systemAutofill ? (
            <>
              <Text style={[styles.meta, { color: colors.fgMuted }]}>
                {ios
                  ? "Turn on Secrets in Settings, General, AutoFill & Passwords."
                  : "Pick Secrets as the autofill service of this phone."}
              </Text>
              <Button
                label={ios ? "Open Settings" : "Pick the autofill service"}
                onPress={() => void secretsNative?.openAutofillSettings()}
              />
            </>
          ) : null}
        </>
      ) : null}

      <SectionLabel label="2FA codes" />
      <Button
        label="Import from Google Authenticator"
        onPress={() => router.push("/import-codes")}
      />

      <SectionLabel label="Devices" />
      <Button label="Add another device" onPress={() => router.push("/scan")} />

      <SectionLabel label="Sync" />
      <Text
        style={[
          styles.meta,
          { color: vault.syncError ? colors.del : colors.fgSubtle },
        ]}
      >
        {vault.syncError ??
          (vault.syncedAt
            ? `Synced at ${new Date(vault.syncedAt).toLocaleTimeString()}.`
            : "Not synced yet.")}
      </Text>
      <Button
        label="Sync now"
        busy={vault.syncing}
        onPress={() => void sync()}
      />

      <View style={styles.signOut}>
        <Button label="Sign out" kind="danger" onPress={confirmSignOut} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 8 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontFamily: fonts.semibold, fontSize: 20 },
  meta: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  signOut: { paddingTop: 24 },
});
