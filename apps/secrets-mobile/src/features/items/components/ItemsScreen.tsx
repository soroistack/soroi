import { useMemo, useState } from "react";
import { router } from "expo-router";
import { Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "~/features/account/session";
import { e2e } from "~/features/api/e2e";
import { useCopy } from "~/features/clipboard/use-copy";
import { EmptyItems } from "~/features/items/components/EmptyItems";
import { ItemRow } from "~/features/items/components/ItemRow";
import { SearchField } from "~/features/items/components/SearchField";
import { SyncLine } from "~/features/items/components/SyncLine";
import { VaultChips } from "~/features/items/components/VaultChips";
import { AppHeader } from "~/features/shell/components/AppHeader";
import { fonts, useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { SectionLabel } from "~/features/ui/components/SectionLabel";
import { lock, sync, useVault } from "~/features/vault/vault-state";
import { searchItems } from "~/features/vault/view";

export function ItemsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { account } = useSession();
  const vault = useVault();
  const [query, setQuery] = useState("");
  const [vaultId, setVaultId] = useState<string | null>(null);
  const { copied, copy } = useCopy();

  const sections = useMemo(() => {
    const found = searchItems(vault.items, query, vaultId);
    return vault.vaults
      .map((v) => ({
        key: v.id,
        title: v.name,
        data: found.filter((item) => item.vaultId === v.id),
      }))
      .filter((section) => section.data.length > 0);
  }, [vault.items, vault.vaults, query, vaultId]);
  const trashed = vault.items.filter((item) => item.deletedAt).length;
  const waiting =
    vault.vaults.length > 0 && vault.vaults.every((v) => v.waiting);

  return (
    <View style={styles.screen}>
      <AppHeader
        subtitle={account?.workspace}
        actions={
          <>
            <HeaderButton icon="lock" label="Lock" onPress={lock} />
            <HeaderButton
              icon="add"
              label="Add an item"
              onPress={() => router.push("/edit")}
            />
            <HeaderButton
              icon="settings"
              label="Settings"
              onPress={() => router.push("/settings")}
            />
          </>
        }
      />
      <View style={styles.tools}>
        <SearchField value={query} onChange={setQuery} />
        {vault.vaults.length > 1 ? (
          <VaultChips
            vaults={vault.vaults}
            value={vaultId}
            onChange={setVaultId}
          />
        ) : null}
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickySectionHeadersEnabled={false}
        onRefresh={() => void sync()}
        refreshing={false}
        renderSectionHeader={({ section }) =>
          sections.length > 1 || vault.vaults.length > 1 ? (
            <View style={styles.section}>
              <SectionLabel
                label={section.title}
                value={String(section.data.length)}
              />
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <ItemRow
            item={item}
            copied={copied === item.id}
            onCopy={(text) => {
              void copy(item.id, text);
              e2e.reportOpened(item.id, "copy");
            }}
          />
        )}
        ListEmptyComponent={
          <EmptyItems searching={Boolean(query)} waiting={waiting} />
        }
        ListFooterComponent={
          <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
            {trashed > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/trash")}
                hitSlop={8}
              >
                <Text style={[styles.link, { color: colors.fgMuted }]}>
                  Trash ({trashed})
                </Text>
              </Pressable>
            ) : null}
            <SyncLine />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tools: { gap: 10, paddingTop: 6, paddingBottom: 4 },
  section: { paddingHorizontal: 16 },
  footer: { alignItems: "center", paddingTop: 16 },
  link: { fontFamily: fonts.medium, fontSize: 14 },
});
