import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { FlatList, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useColors } from "~/features/theme/theme";
import { TrashRow } from "~/features/trash/components/TrashRow";
import { setTrashed, useVault } from "~/features/vault/vault-state";

/** Trashed items. The server deletes them for good 30 days after they were trashed. */
export function TrashScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const vault = useVault();
  const trashed = vault.items
    .filter((item) => item.deletedAt)
    .sort((a, b) => Date.parse(b.deletedAt!) - Date.parse(a.deletedAt!));
  const editable = new Set(
    vault.vaults.filter((v) => v.canEdit).map((v) => v.id),
  );
  return (
    <FlatList
      data={trashed}
      keyExtractor={(item) => item.id}
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      renderItem={({ item }) => (
        <TrashRow
          item={item}
          canRestore={editable.has(item.vaultId)}
          onRestore={() => {
            void setTrashed(item, false);
            void notificationAsync(NotificationFeedbackType.Success);
          }}
        />
      )}
      ListEmptyComponent={
        <Text style={[styles.empty, { color: colors.fgMuted }]}>
          The trash is empty.
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    textAlign: "center",
    padding: 32,
  },
});
