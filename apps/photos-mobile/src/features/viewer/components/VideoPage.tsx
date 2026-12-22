import type { MediaItem } from "~/features/api/types";
import { useEffect } from "react";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { StyleSheet, View } from "react-native";
import { mediaHeaders, mediaSource, mediaUrl } from "~/features/api/media";
import { viewer } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** The video plays only while its page is in view. The server answers Range requests, so it seeks. */
export function VideoPage({
  item,
  width,
  height,
  active,
  locked,
}: {
  item: MediaItem;
  width: number;
  height: number;
  active: boolean;
  locked: boolean;
}) {
  const player = useVideoPlayer(
    active
      ? { uri: mediaUrl(item.id, "original"), headers: mediaHeaders(locked) }
      : null,
  );

  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);

  if (!active)
    return (
      <View style={[styles.page, { width, height }]}>
        {item.hasThumb ? (
          <Image
            source={mediaSource(item.id, "thumb", locked)}
            style={{ width, height }}
            contentFit="contain"
            cachePolicy={locked ? "none" : "disk"}
          />
        ) : null}
        <View style={styles.play}>
          <Icon name="play" color={viewer.fg} size={36} />
        </View>
      </View>
    );

  return (
    <View style={[styles.page, { width, height }]}>
      <VideoView
        player={player}
        style={{ width, height: height * 0.8 }}
        contentFit="contain"
        nativeControls
        fullscreenOptions={{ enable: true }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: "center", justifyContent: "center" },
  play: { position: "absolute" },
});
