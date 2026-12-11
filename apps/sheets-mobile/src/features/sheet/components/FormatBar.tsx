import type { useSheetEditor } from "~/features/sheet/use-sheet-editor";
import type { IconName } from "~/features/ui/components/Icon";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { FillRow } from "~/features/sheet/components/FillRow";
import { FormatButton } from "~/features/sheet/components/FormatButton";
import { useColors } from "~/features/theme/theme";

type Format = ReturnType<typeof useSheetEditor>["format"];

const ALIGN_ICONS: Record<string, IconName> = {
  left: "alignLeft",
  center: "alignCenter",
  right: "alignRight",
};

const NUMBER_TEXT: Record<string, string> = {
  number: "0.00",
  percent: "%",
  euro: "€",
};

/** The few formats of the phone app: bold, italic, alignment, number format, fill, and rows and columns. */
export function FormatBar({
  format,
  onLines,
}: {
  format: Format;
  onLines: () => void;
}) {
  const colors = useColors();
  const [fills, setFills] = useState(false);
  const active = format.active;
  return (
    <View style={{ backgroundColor: colors.surface }}>
      {fills ? (
        <FillRow
          value={active.fill}
          onPick={(fill) => {
            format.setFill(fill);
            setFills(false);
          }}
        />
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tools}
      >
        <FormatButton
          icon="bold"
          label="Bold"
          on={active.bold}
          onPress={format.toggleBold}
        />
        <FormatButton
          icon="italic"
          label="Italic"
          on={active.italic}
          onPress={format.toggleItalic}
        />
        <FormatButton
          icon={ALIGN_ICONS[active.align ?? ""] ?? "alignLeft"}
          label={`Alignment: ${active.align ?? "automatic"}`}
          on={active.align !== null}
          onPress={format.cycleAlign}
        />
        <FormatButton
          text={active.numberFormat ? NUMBER_TEXT[active.numberFormat] : "123"}
          label={`Number format: ${active.numberFormat ?? "plain"}`}
          on={active.numberFormat !== null}
          onPress={format.cycleNumberFormat}
        />
        <FormatButton
          icon="fill"
          label="Fill colour"
          on={fills || active.fill !== null}
          onPress={() => setFills(!fills)}
        />
        <FormatButton icon="clear" label="Clear cells" onPress={format.clear} />
        <FormatButton icon="lines" label="Rows and columns" onPress={onLines} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tools: { gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
});
