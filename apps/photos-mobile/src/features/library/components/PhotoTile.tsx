import type { MediaItem } from "~/features/api/types";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { mediaSource } from "~/features/api/media";
import { durationLabel } from "~/features/library/dates";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

export function PhotoTile({
  item,
  size,
  locked,
  onPress,
}: {
  item: MediaItem;
  size: number;
  locked: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={item.fileName}
      onPress={onPress}
      style={({ pressed }) => [
        { width: size, height: size, backgroundColor: colors.surface },
        pressed && { opacity: 0.7 },
      ]}
    >
      {item.hasThumb ? (
        <Image
          source={mediaSource(item.id, "thumb", locked)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy={locked ? "none" : "disk"}
          recyclingKey={item.id}
          transition={120}
        />
      ) : (
        <View style={styles.noThumb}>
          <Text
            numberOfLines={2}
            style={[styles.name, { color: colors.fgSubtle }]}
          >
            {item.fileName}
          </Text>
        </View>
      )}
      {item.kind === "video" && item.durationMs ? (
        <Text style={styles.duration}>{durationLabel(item.durationMs)}</Text>
      ) : null}
      {item.favorite ? (
        <View style={styles.favorite}>
          <Icon name="heartFill" color="#ffffff" size={13} />
        </View>
      ) : null}
    </Pressable>
  );
}

const shadow = {
  textShadowColor: "#00000099",
  textShadowRadius: 3,
  textShadowOffset: { width: 0, height: 1 },
};

const styles = StyleSheet.create({
  noThumb: { flex: 1, alignItems: "center", justifyContent: "center", padding: 6 },
  name: { fontFamily: fonts.mono, fontSize: 10, textAlign: "center" },
  duration: {
    position: "absolute",
    right: 5,
    bottom: 3,
    color: "#ffffff",
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    ...shadow,
  },
  favorite: { position: "absolute", left: 5, bottom: 5 },
});
