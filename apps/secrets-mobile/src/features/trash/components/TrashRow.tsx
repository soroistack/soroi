import type { ViewItem } from "~/features/vault/view";
import { StyleSheet, Text, View } from "react-native";
import { KindIcon } from "~/features/items/components/KindIcon";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { daysLeftInTrash } from "~/features/vault/view";

export function TrashRow({
  item,
  canRestore,
  onRestore,
}: {
  item: ViewItem;
  canRestore: boolean;
  onRestore: () => void;
}) {
  const colors = useColors();
  const days = item.deletedAt ? daysLeftInTrash(item.deletedAt) : 30;
  return (
    <View style={styles.row}>
      <KindIcon kind={item.data.kind} />
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.fg }]}>
          {item.data.name || "Untitled"}
        </Text>
        <Text
          style={[
            styles.meta,
            { color: days <= 3 ? colors.del : colors.fgSubtle },
          ]}
        >
          {days === 0
            ? "Deleted for good today"
            : `Deleted for good in ${days} day${days === 1 ? "" : "s"}`}
        </Text>
      </View>
      {canRestore ? <Button label="Restore" onPress={onRestore} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.medium, fontSize: 16 },
  meta: { fontFamily: fonts.body, fontSize: 13 },
});
