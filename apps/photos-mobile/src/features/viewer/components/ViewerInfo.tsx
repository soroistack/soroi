import type { MediaItem } from "~/features/api/types";
import { StyleSheet, Text, View } from "react-native";
import { useDetail } from "~/features/api/queries";
import { fullLabel } from "~/features/library/dates";
import { fonts, viewer } from "~/features/theme/theme";

function sizeLabel(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** The date and place under the photo. With `open`, the file, camera and albums too. */
export function ViewerInfo({ item, open }: { item: MediaItem; open: boolean }) {
  const detail = useDetail(item.id, open);
  const data = detail.data;
  const lines = data
    ? [
        `${data.fileName} · ${sizeLabel(data.size)}${data.width ? ` · ${data.width}×${data.height}` : ""}`,
        data.camera,
        data.description || null,
        data.labels.length ? data.labels.join(", ") : null,
        data.albums.length
          ? `In ${data.albums.map((album) => album.title).join(", ")}`
          : null,
        data.ownerName ? `Shared by ${data.ownerName}` : null,
      ].filter((line): line is string => Boolean(line))
    : [];
  return (
    <View style={styles.info}>
      <Text style={styles.date}>{fullLabel(item.takenAt)}</Text>
      {item.place ? <Text style={styles.line}>{item.place}</Text> : null}
      {open
        ? lines.map((line) => (
            <Text key={line} style={styles.line}>
              {line}
            </Text>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  info: { gap: 3 },
  date: { color: viewer.fg, fontFamily: fonts.semibold, fontSize: 15 },
  line: { color: viewer.fgMuted, fontFamily: fonts.body, fontSize: 13 },
});
