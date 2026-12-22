import type { MediaItem } from "~/features/api/types";
import { useEffect, useMemo, useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFavorite, useTrash } from "~/features/api/queries";
import { viewer } from "~/features/theme/theme";
import { confirm, tell } from "~/features/ui/confirm";
import { PhotoPage } from "~/features/viewer/components/PhotoPage";
import { VideoPage } from "~/features/viewer/components/VideoPage";
import { ViewerButton } from "~/features/viewer/components/ViewerButton";
import { ViewerInfo } from "~/features/viewer/components/ViewerInfo";
import { viewerList } from "~/features/viewer/viewer-list";

/** Full-screen photos and videos. A swipe goes to the next tile of the grid it came from. */
export function ViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const start = useMemo(() => viewerList(), []);
  const [items, setItems] = useState<MediaItem[]>(start);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      start.findIndex((item) => item.id === id),
    ),
  );
  const [bars, setBars] = useState(true);
  const [info, setInfo] = useState(false);
  const favorites = useFavorite();
  const trash = useTrash();
  const item = items[index];

  // After Android restores a killed app, the grid's list is gone. The viewer then closes.
  useEffect(() => {
    if (!item && router.canGoBack()) router.back();
  }, [item]);

  if (!item) return null;

  // The next photo shows, or the viewer closes.
  function drop(gone: MediaItem) {
    void notificationAsync(NotificationFeedbackType.Success);
    const next = items.filter((entry) => entry.id !== gone.id);
    if (!next.length) {
      router.back();
      return;
    }
    setItems(next);
    setIndex((at) => Math.min(at, next.length - 1));
  }

  function toggleFavorite(current: MediaItem) {
    const favorite = !current.favorite;
    setItems((list) =>
      list.map((entry) =>
        entry.id === current.id ? { ...entry, favorite } : entry,
      ),
    );
    favorites.mutate({ ids: [current.id], favorite });
  }

  async function moveToTrash(current: MediaItem) {
    const sure = await confirm(
      "Move to trash?",
      "It leaves your Soroi library on every device and is deleted for good after 30 days. A copy on this phone stays.",
      "Move to trash",
    );
    if (!sure) return;
    trash.mutate([current.id], {
      onSuccess: () => drop(current),
      onError: (error) => tell("Could not move it to the trash", error.message),
    });
  }

  return (
    <View style={[styles.screen, { backgroundColor: viewer.canvas }]}>
      <FlatList
        data={items}
        horizontal
        pagingEnabled
        initialScrollIndex={index}
        getItemLayout={(_, at) => ({
          length: width,
          offset: width * at,
          index: at,
        })}
        keyExtractor={(entry) => entry.id}
        showsHorizontalScrollIndicator={false}
        windowSize={3}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item: entry, index: at }) =>
          entry.kind === "video" ? (
            <VideoPage
              item={entry}
              width={width}
              height={height}
              active={at === index}
            />
          ) : (
            <PhotoPage
              item={entry}
              width={width}
              height={height}
              onTap={() => setBars((shown) => !shown)}
            />
          )
        }
      />
      {bars ? (
        <>
          <Animated.View
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(150)}
            style={[
              styles.top,
              { paddingTop: insets.top, backgroundColor: viewer.bar },
            ]}
          >
            <ViewerButton
              icon="back"
              label="Back"
              onPress={() => router.back()}
            />
            <View style={styles.actions}>
              <ViewerButton
                icon={item.favorite ? "heartFill" : "heart"}
                label={
                  item.favorite ? "Remove from favorites" : "Add to favorites"
                }
                onPress={() => toggleFavorite(item)}
              />
              <ViewerButton
                icon="info"
                label="Info"
                onPress={() => setInfo((open) => !open)}
              />
              <ViewerButton
                icon="trash"
                label="Move to trash"
                onPress={() => void moveToTrash(item)}
              />
            </View>
          </Animated.View>
          <Animated.View
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(150)}
            style={[
              styles.bottom,
              {
                paddingBottom: insets.bottom + 12,
                backgroundColor: viewer.bar,
              },
            ]}
          >
            <ViewerInfo item={item} open={info} />
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  actions: { marginLeft: "auto", flexDirection: "row" },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
