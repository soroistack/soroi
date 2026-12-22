import type { MediaItem } from "~/features/api/types";
import { Image } from "expo-image";
import { Platform, Pressable, ScrollView, StyleSheet } from "react-native";
import { mediaSource } from "~/features/api/media";

/** One photo, fitted to the screen. Pinch zooms on iOS. A tap shows or hides the bars. */
export function PhotoPage({
  item,
  width,
  height,
  locked,
  onTap,
}: {
  item: MediaItem;
  width: number;
  height: number;
  locked: boolean;
  onTap: () => void;
}) {
  const image = (
    <Image
      source={mediaSource(item.id, item.hasThumb ? "preview" : "original", locked)}
      placeholder={item.hasThumb ? mediaSource(item.id, "thumb", locked) : undefined}
      placeholderContentFit="contain"
      style={{ width, height }}
      contentFit="contain"
      cachePolicy={locked ? "none" : "disk"}
      recyclingKey={item.id}
      transition={150}
    />
  );
  return (
    <ScrollView
      style={{ width, height }}
      contentContainerStyle={styles.center}
      maximumZoomScale={Platform.OS === "ios" ? 4 : 1}
      minimumZoomScale={1}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      centerContent
    >
      <Pressable onPress={onTap}>{image}</Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center" },
});
