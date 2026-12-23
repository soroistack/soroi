import type { Workbook } from "~/features/book/model";
import { useState } from "react";
import { router } from "expo-router";
import { StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { setTitle } from "~/features/book/edits";
import { DEFAULT_TITLE } from "~/features/book/model";
import { changeBook } from "~/features/store/books";
import { SyncMark } from "~/features/sync/components/SyncMark";
import { fonts, useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";

/** Back, the sheet's title (tap to rename) and whether the sheet has reached the server. */
export function SheetHeader({ book }: { book: Workbook }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<string | null>(null);

  function save() {
    if (draft === null) return;
    const title = draft.trim() || DEFAULT_TITLE;
    setDraft(null);
    if (title !== book.title)
      changeBook(book.id, (current) => setTitle(current, title));
  }

  return (
    <View style={[styles.header, { paddingTop: insets.top + 4 }]}>
      <HeaderButton icon="back" label="Sheets" onPress={() => router.back()} />
      <TextInput
        value={draft ?? book.title}
        onChangeText={setDraft}
        onFocus={() => setDraft(book.title)}
        onBlur={save}
        onSubmitEditing={save}
        returnKeyType="done"
        maxLength={200}
        accessibilityLabel="Sheet title"
        selectTextOnFocus
        style={[styles.title, { color: colors.fg }]}
      />
      <SyncMark dirty={book.sync.dirty} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingBottom: 4,
  },
  title: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 17,
    paddingVertical: 6,
  },
});
