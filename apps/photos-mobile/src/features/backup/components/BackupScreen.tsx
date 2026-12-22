import type { RollItem } from "~/features/backup/camera-roll.shared";
import { FlatList, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BackupControls } from "~/features/backup/components/BackupControls";
import { QueueRow } from "~/features/backup/components/QueueRow";
import { useBackupStatus } from "~/features/backup/engine";
import { sizeLabel } from "~/features/backup/plan";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

type Row =
  | { type: "label"; key: string; label: string; count: number }
  | { type: "item"; key: string; item: RollItem; reason?: string };

function takenLabel(item: RollItem) {
  return new Date(item.created).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

export function BackupScreen() {
  const insets = useSafeAreaInsets();
  const { waiting, refused, current } = useBackupStatus();
  const rows: Row[] = [];
  if (waiting.length)
    rows.push({
      type: "label",
      key: "waiting",
      label: "Waiting",
      count: waiting.length,
    });
  for (const item of waiting) rows.push({ type: "item", key: item.id, item });
  if (refused.length)
    rows.push({
      type: "label",
      key: "refused",
      label: "Only on this phone",
      count: refused.length,
    });
  for (const { item, reason } of refused)
    rows.push({ type: "item", key: item.id, item, reason });

  function renderRow({ item: row }: { item: Row }) {
    if (row.type === "label")
      return (
        <SectionLabel
          label={row.label}
          value={row.count.toLocaleString("en")}
        />
      );
    if (current?.id === row.item.id)
      return (
        <QueueRow
          item={row.item}
          detail={`${sizeLabel(current.sent)} of ${sizeLabel(current.size)}`}
          progress={current.sent / current.size}
        />
      );
    return (
      <QueueRow item={row.item} detail={row.reason ?? takenLabel(row.item)} />
    );
  }

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={renderRow}
      ListHeaderComponent={<BackupControls />}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: insets.bottom + 24 },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 8 },
});
