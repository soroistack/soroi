import type { Workbook } from "~/features/book/model";
import { useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addTab } from "~/features/book/edits";
import { newId } from "~/features/book/model";
import { createEvaluator } from "~/features/formulas/evaluate";
import { Grid } from "~/features/grid/components/Grid";
import { CellBar } from "~/features/sheet/components/CellBar";
import { EditorBar } from "~/features/sheet/components/EditorBar";
import { FormatBar } from "~/features/sheet/components/FormatBar";
import { SheetHeader } from "~/features/sheet/components/SheetHeader";
import { TabBar } from "~/features/sheet/components/TabBar";
import { useSheetEditor } from "~/features/sheet/use-sheet-editor";
import { changeBook, useBook } from "~/features/store/books";
import { useColors } from "~/features/theme/theme";
import { ScreenState } from "~/features/ui/components/ScreenState";

function evaluatorOf(book: Workbook) {
  return createEvaluator({
    tabs: book.tabs.map((tab) => ({
      name: tab.name,
      cells: new Map(
        [...tab.cells]
          .filter(([, cell]) => cell.input !== "")
          .map(([key, cell]) => [key, cell.input]),
      ),
    })),
  });
}

/** One sheet: its grid, the bar for the active cell, formats and tabs. */
export function SheetScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const book = useBook(id);
  const [tabId, setTabId] = useState<string | null>(null);
  const found = book ? book.tabs.findIndex((tab) => tab.id === tabId) : -1;
  const tabIndex = Math.max(0, found);
  const tab = book?.tabs[tabIndex];
  const evaluator = useMemo(() => (book ? evaluatorOf(book) : null), [book]);
  const editor = useSheetEditor(book, tabIndex, evaluator);

  if (!book || !tab || !evaluator) {
    return (
      <ScreenState
        error={
          new Error(
            "This sheet is gone. It was deleted, maybe on another device.",
          )
        }
        onRetry={() => router.back()}
      />
    );
  }

  function pickTab(next: string) {
    if (next === tab?.id) return;
    editor.commit();
    editor.resetSelection();
    setTabId(next);
  }

  function newTab() {
    if (!book) return;
    if (book.tabs.length >= 50) return;
    const made = newId();
    changeBook(book.id, (current) => addTab(current, made));
    pickTab(made);
  }

  const edit = editor.edit;
  const shown = edit ? edit.text : (editor.active?.input ?? "");

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.screen, { backgroundColor: colors.canvas }]}
    >
      <SheetHeader book={book} />
      <CellBar
        pos={editor.selection.anchor}
        text={shown}
        editing={Boolean(edit)}
        onPress={() => editor.startEdit()}
      />
      <Grid
        tab={tab}
        tabIndex={tabIndex}
        evaluator={evaluator}
        selection={editor.selection}
        formula={edit ? { text: edit.text, picked: edit.picked } : null}
        dragFrom={editor.dragFrom}
        reveal={editor.reveal}
        onTap={editor.tapCell}
        onDrag={editor.dragCell}
      />
      {edit ? (
        <EditorBar
          edit={edit}
          keyboard={editor.keyboard}
          onKeyboard={editor.setKeyboard}
          onText={editor.setText}
          onNext={() => editor.commit("down")}
          onDone={() => editor.commit()}
          onCancel={editor.cancel}
        />
      ) : (
        <View style={{ paddingBottom: insets.bottom }}>
          <FormatBar
            format={editor.format}
            onLines={() =>
              router.push({
                pathname: "/lines",
                params: {
                  id: book.id,
                  tab: tab.id,
                  row: String(editor.selection.anchor.row),
                  col: String(editor.selection.anchor.col),
                },
              })
            }
          />
          <TabBar
            tabs={book.tabs}
            active={tab.id}
            onPick={pickTab}
            onAdd={newTab}
            onMenu={(id) =>
              router.push({
                pathname: "/tab",
                params: { id: book.id, tab: id },
              })
            }
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
