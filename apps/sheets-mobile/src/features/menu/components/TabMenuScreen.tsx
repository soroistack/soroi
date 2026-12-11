import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { deleteTab, moveTab, renameTab } from "~/features/book/edits";
import { changeBook, useBook } from "~/features/store/books";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { MenuRow } from "~/features/ui/components/MenuRow";

/** Rename, move or delete one tab. */
export function TabMenuScreen() {
  const colors = useColors();
  const params = useLocalSearchParams<{ id: string; tab: string }>();
  const book = useBook(params.id);
  const index = book?.tabs.findIndex((tab) => tab.id === params.tab) ?? -1;
  const tab = index >= 0 ? book?.tabs[index] : undefined;
  const [name, setName] = useState(tab?.name ?? "");
  const [error, setError] = useState<string | null>(null);

  if (!book || !tab) return null;
  const id = book.id;

  function rename() {
    if (!book) return;
    const result = renameTab(book, index, name);
    if (typeof result === "string") {
      setError(result);
      return;
    }
    changeBook(id, (current) => {
      const next = renameTab(current, index, name);
      return typeof next === "string" ? current : next;
    });
    router.back();
  }

  function move(to: number) {
    changeBook(id, (current) => moveTab(current, index, to));
    router.back();
  }

  function remove() {
    Alert.alert(
      `Delete ${tab?.name}?`,
      "Its cells are gone for good, here and on every device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            changeBook(id, (current) => deleteTab(current, index));
            router.back();
          },
        },
      ],
    );
  }

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.heading, { color: colors.fg }]}>Tab</Text>
      <View style={styles.rename}>
        <TextInput
          value={name}
          onChangeText={(text) => {
            setName(text);
            setError(null);
          }}
          onSubmitEditing={rename}
          maxLength={80}
          returnKeyType="done"
          accessibilityLabel="Tab name"
          style={[
            styles.field,
            { color: colors.fg, backgroundColor: colors.surface },
          ]}
        />
        <Button label="Rename" onPress={rename} />
      </View>
      {error ? (
        <Text style={[styles.error, { color: colors.del }]}>{error}</Text>
      ) : null}
      <MenuRow
        label="Move left"
        disabled={index === 0}
        onPress={() => move(index - 1)}
      />
      <MenuRow
        label="Move right"
        disabled={index === book.tabs.length - 1}
        onPress={() => move(index + 1)}
      />
      <MenuRow
        label="Delete tab"
        danger
        disabled={book.tabs.length <= 1}
        onPress={remove}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 4, paddingVertical: 24, gap: 4 },
  heading: { fontFamily: fonts.semibold, fontSize: 20, paddingHorizontal: 12 },
  rename: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  field: {
    flex: 1,
    height: 44,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  error: { fontFamily: fonts.body, fontSize: 13, paddingHorizontal: 12 },
});
