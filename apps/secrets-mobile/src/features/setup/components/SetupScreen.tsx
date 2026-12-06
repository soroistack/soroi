import { openBrowserAsync } from "expo-web-browser";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SECRETS_URL } from "~/features/account/account";
import { signOut } from "~/features/account/session";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { startVault, useVault } from "~/features/vault/vault-state";

/** Between sign-in and unlock: loading, no connection on the first start, or no vault keys yet. */
export function SetupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const vault = useVault();

  if (vault.status === "loading") {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const offline = vault.status === "offline";
  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <View style={styles.intro}>
        <Text style={[styles.title, { color: colors.fg }]}>
          {offline ? "No connection" : "Set up Secrets first"}
        </Text>
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          {offline && vault.status === "offline"
            ? `${vault.message} The phone needs the server once to fetch your vault keys.`
            : "Your account has no vault keys yet. Create them on the web: you pick a master password and get a recovery kit with your secret key. Then come back here."}
        </Text>
      </View>
      <View style={styles.actions}>
        {offline ? null : (
          <Button
            label="Open secrets.soroi.dev"
            kind="primary"
            onPress={() => void openBrowserAsync(SECRETS_URL)}
          />
        )}
        <Button label="Try again" onPress={() => void startVault()} />
        <Button label="Sign out" kind="danger" onPress={() => void signOut()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  screen: { flex: 1, paddingHorizontal: 24, justifyContent: "space-between" },
  intro: { gap: 14 },
  title: { fontFamily: fonts.semibold, fontSize: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  actions: { gap: 10 },
});
