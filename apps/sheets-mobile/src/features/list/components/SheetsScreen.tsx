import { router } from "expo-router";
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSession } from "~/features/account/session";
import { SheetRow } from "~/features/list/components/SheetRow";
import { SyncNote } from "~/features/list/components/SyncNote";
import { AppHeader } from "~/features/shell/components/AppHeader";
import { createBook, deleteBook, useBooks } from "~/features/store/books";
import { syncNow, useSyncStatus } from "~/features/sync/engine";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { HeaderButton } from "~/features/ui/components/HeaderButton";

/** The workspace's sheets, newest first. They open from the phone's copy, so they open offline too. */
export function SheetsScreen() {
  const colors = useColors();
  const { account } = useSession();
  const books = useBooks();
  const status = useSyncStatus();

  function create() {
    router.push({ pathname: "/sheet/[id]", params: { id: createBook() } });
  }

  function confirmDelete(id: string, title: string) {
    Alert.alert(
      `Delete ${title}?`,
      "It is deleted for everyone in the workspace, on every device.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => deleteBook(id) },
      ],
    );
  }

  return (
    <View style={styles.screen}>
      <AppHeader
        subtitle={account?.workspace}
        actions={
          <>
            <HeaderButton icon="add" label="New sheet" onPress={create} />
            <HeaderButton
              icon="settings"
              label="Settings"
              onPress={() => router.push("/settings")}
            />
          </>
        }
      />
      <SyncNote />
      <FlatList
        data={books}
        keyExtractor={(book) => book.id}
        renderItem={({ item }) => (
          <SheetRow
            book={item}
            onPress={() =>
              router.push({ pathname: "/sheet/[id]", params: { id: item.id } })
            }
            onLongPress={() => confirmDelete(item.id, item.title)}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={status.syncing && books.length > 0}
            onRefresh={() => void syncNow()}
            tintColor={colors.fgSubtle}
          />
        }
        contentContainerStyle={books.length ? styles.list : styles.empty}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyText, { color: colors.fgMuted }]}>
              {status.syncing && !status.lastSync
                ? "Getting your sheets…"
                : "No sheets yet."}
            </Text>
            <Button label="New sheet" kind="primary" onPress={create} />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingVertical: 8 },
  empty: { flexGrow: 1, justifyContent: "center", padding: 24 },
  emptyBox: { gap: 16, alignItems: "center" },
  emptyText: { fontFamily: fonts.body, fontSize: 16 },
});
