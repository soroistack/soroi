import type { RollItem } from "~/features/backup/camera-roll.shared";
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";
import { ProgressLine } from "~/features/backup/components/ProgressLine";
import { fonts, radius, useColors } from "~/features/theme/theme";

/** A photo or video of the phone that is not in the library yet. */
export function QueueRow({
  item,
  detail,
  progress,
}: {
  item: RollItem;
  detail: string;
  progress?: number;
}) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Image
        source={{ uri: item.thumb }}
        style={[styles.thumb, { backgroundColor: colors.surface }]}
        contentFit="cover"
        recyclingKey={item.id}
      />
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.fg }]}>
          {item.name}
        </Text>
        <Text style={[styles.detail, { color: colors.fgMuted }]}>{detail}</Text>
        {progress === undefined ? null : <ProgressLine value={progress} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  thumb: { width: 44, height: 44, borderRadius: radius.chip },
  text: { flex: 1, gap: 3 },
  name: { fontFamily: fonts.medium, fontSize: 15 },
  detail: { fontFamily: fonts.body, fontSize: 13 },
});
