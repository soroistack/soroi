import type { HistoryEntry } from "~/features/vault/vault-state";
import { useCallback, useEffect, useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HistoryRow } from "~/features/history/components/HistoryRow";
import { mainSecret } from "~/features/items/item";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { loadHistory, saveItem, useVault } from "~/features/vault/vault-state";

/** Every version of one item. Restoring writes the old content as a new version, so nothing is lost. */
export function HistoryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const vault = useVault();
  const item = vault.items.find((candidate) => candidate.id === id);
  const canEdit = Boolean(
    vault.vaults.find((v) => v.id === item?.vaultId)?.canEdit,
  );
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  const load = useCallback(() => {
    if (!item) return;
    setError(null);
    loadHistory(item)
      .then(setEntries)
      .catch((e: unknown) =>
        setError(
          e instanceof Error ? e : new Error("Could not load the history."),
        ),
      );
  }, [item?.id, item?.vaultId]);

  useEffect(load, [load]);

  if (!item || !entries)
    return (
      <ScreenState
        error={item ? error : new Error("This item is gone.")}
        onRetry={load}
      />
    );

  const chosen = entries.find((entry) => entry.version === picked);
  const ascending = [...entries].sort((a, b) => a.version - b.version);

  async function restore(entry: HistoryEntry) {
    if (!item || !entry.data) return;
    try {
      await saveItem({
        vaultId: item.vaultId,
        itemId: item.id,
        data: entry.data,
      });
      void notificationAsync(NotificationFeedbackType.Success);
      router.back();
    } catch (e) {
      Alert.alert(
        "Could not restore",
        e instanceof Error ? e.message : "Try again.",
      );
    }
  }

  return (
    <FlatList
      data={entries}
      keyExtractor={(entry) => String(entry.version)}
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      renderItem={({ item: entry }) => (
        <HistoryRow
          entry={entry}
          previous={
            ascending[
              ascending.findIndex((e) => e.version === entry.version) - 1
            ]
          }
          current={entry.version === entries[0]?.version}
          selected={entry.version === picked}
          onPress={() =>
            setPicked(entry.version === picked ? null : entry.version)
          }
        />
      )}
      ListFooterComponent={
        chosen ? (
          <View style={[styles.preview, { backgroundColor: colors.surface }]}>
            {chosen.data ? (
              <>
                <Text style={[styles.name, { color: colors.fg }]}>
                  {chosen.data.name}
                </Text>
                {chosen.data.username ? (
                  <Text style={[styles.meta, { color: colors.fgMuted }]}>
                    {chosen.data.username}
                  </Text>
                ) : null}
                <Text style={[styles.meta, { color: colors.fgSubtle }]}>
                  {chosen.data.fields.length} field
                  {chosen.data.fields.length === 1 ? "" : "s"}
                  {mainSecret(chosen.data)
                    ? `, ${mainSecret(chosen.data)!.label.toLowerCase()} set`
                    : ""}
                </Text>
                {canEdit && chosen.version !== entries[0]?.version ? (
                  <Button
                    label={`Restore version ${chosen.version}`}
                    kind="primary"
                    onPress={() => void restore(chosen)}
                  />
                ) : null}
              </>
            ) : (
              <Text style={[styles.meta, { color: colors.fgMuted }]}>
                This phone holds no key for this version.
              </Text>
            )}
          </View>
        ) : (
          <Text style={[styles.hint, { color: colors.fgSubtle }]}>
            Tap a version to see it.
          </Text>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  preview: { margin: 16, padding: 14, borderRadius: radius.panel, gap: 8 },
  name: { fontFamily: fonts.semibold, fontSize: 16 },
  meta: { fontFamily: fonts.body, fontSize: 14 },
  hint: {
    fontFamily: fonts.body,
    fontSize: 13,
    textAlign: "center",
    padding: 16,
  },
});
