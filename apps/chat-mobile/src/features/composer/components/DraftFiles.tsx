import type { PickedFile } from "~/features/chat/types";
import { Image } from "expo-image";
import { ScrollView, StyleSheet, View } from "react-native";
import { FileChip } from "~/features/files/components/FileChip";
import { isImageType } from "~/features/files/file-kind";
import { radius, useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";

/** The photos and files that go with the message being written. */
export function DraftFiles({
  files,
  onRemove,
}: {
  files: PickedFile[];
  onRemove: (file: PickedFile) => void;
}) {
  const colors = useColors();
  if (!files.length) return null;
  return (
    <ScrollView
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.list}
    >
      {files.map((file) => {
        const remove = (
          <HeaderButton
            icon="close"
            label={`Remove ${file.name}`}
            onPress={() => onRemove(file)}
          />
        );
        return isImageType(file.type) ? (
          <View key={file.uri}>
            <Image source={file.uri} contentFit="cover" style={styles.image} />
            <View style={[styles.remove, { backgroundColor: colors.canvas }]}>
              {remove}
            </View>
          </View>
        ) : (
          <View key={file.uri} style={styles.file}>
            <FileChip file={file}>{remove}</FileChip>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, padding: 4, alignItems: "center" },
  image: { width: 72, height: 72, borderRadius: radius.control },
  remove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  file: { maxWidth: 260 },
});
