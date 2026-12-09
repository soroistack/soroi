import type { Edit } from "~/features/formulas/refs";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text } from "react-native";
import { editLines } from "~/features/book/edits";
import { colName } from "~/features/formulas/address";
import { changeBook, useBook } from "~/features/store/books";
import { fonts, useColors } from "~/features/theme/theme";
import { MenuRow } from "~/features/ui/components/MenuRow";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

/** Rows and columns in and out, at the active cell. Formulas keep pointing at the same cells. */
export function LinesScreen() {
  const colors = useColors();
  const params = useLocalSearchParams<{
    id: string;
    tab: string;
    row: string;
    col: string;
  }>();
  const book = useBook(params.id);
  const index = book?.tabs.findIndex((tab) => tab.id === params.tab) ?? -1;
  const row = Number(params.row) || 0;
  const col = Number(params.col) || 0;

  function run(edit: Edit) {
    if (book && index >= 0)
      changeBook(book.id, (current) => editLines(current, index, edit));
    router.back();
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.heading, { color: colors.fg }]}>
        Rows and columns
      </Text>
      <SectionLabel label={`Row ${row + 1}`} />
      <MenuRow
        label="Insert a row above"
        onPress={() => run({ axis: "row", at: row, count: 1 })}
      />
      <MenuRow
        label="Insert a row below"
        onPress={() => run({ axis: "row", at: row + 1, count: 1 })}
      />
      <MenuRow
        label={`Delete row ${row + 1}`}
        danger
        onPress={() => run({ axis: "row", at: row, count: -1 })}
      />
      <SectionLabel label={`Column ${colName(col)}`} />
      <MenuRow
        label="Insert a column to the left"
        onPress={() => run({ axis: "col", at: col, count: 1 })}
      />
      <MenuRow
        label="Insert a column to the right"
        onPress={() => run({ axis: "col", at: col + 1, count: 1 })}
      />
      <MenuRow
        label={`Delete column ${colName(col)}`}
        danger
        onPress={() => run({ axis: "col", at: col, count: -1 })}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 4, paddingVertical: 24 },
  heading: { fontFamily: fonts.semibold, fontSize: 20, paddingHorizontal: 12 },
});
