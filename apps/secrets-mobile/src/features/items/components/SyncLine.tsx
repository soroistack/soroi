import { Pressable, StyleSheet, Text } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { sync, useVault } from "~/features/vault/vault-state";

function ago(time: number) {
  const minutes = Math.floor((Date.now() - time) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ago`;
}

/** How fresh the local copy is. Tap to sync now. */
export function SyncLine() {
  const colors = useColors();
  const vault = useVault();
  const pending = vault.items.filter(
    (item) => item.pending && !item.error,
  ).length;
  const text = vault.syncing
    ? "Syncing…"
    : vault.syncError
      ? `Offline. ${pending ? `${pending} change${pending === 1 ? "" : "s"} wait on this phone.` : "Showing the copy on this phone."}`
      : vault.syncedAt
        ? `Synced ${ago(vault.syncedAt)}`
        : "Not synced yet";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => void sync()}
      hitSlop={8}
    >
      <Text
        style={[
          styles.text,
          { color: vault.syncError ? colors.del : colors.fgSubtle },
        ]}
      >
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: fonts.body,
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 12,
  },
});
