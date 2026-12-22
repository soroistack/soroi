import type { MediaItem } from "~/features/api/types";
import { useEffect, useMemo, useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import {
  ActionSheetIOS,
  Alert,
  FlatList,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMediaActions } from "~/features/api/queries";
import { viewer } from "~/features/theme/theme";
import { PhotoPage } from "~/features/viewer/components/PhotoPage";
import { VideoPage } from "~/features/viewer/components/VideoPage";
import { ViewerButton } from "~/features/viewer/components/ViewerButton";
import { ViewerInfo } from "~/features/viewer/components/ViewerInfo";
import { viewerList } from "~/features/viewer/viewer-list";

type Choice = { label: string; danger?: boolean; run: () => void };

function choose(title: string, choices: Choice[]) {
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...choices.map((choice) => choice.label), "Cancel"],
        cancelButtonIndex: choices.length,
        destructiveButtonIndex: choices.flatMap((choice, i) =>
          choice.danger ? [i] : [],
        ),
      },
      (index) => choices[index]?.run(),
    );
    return;
  }
  Alert.alert(title, undefined, [
    ...choices.map((choice) => ({
      text: choice.label,
      style: choice.danger ? ("destructive" as const) : ("default" as const),
      onPress: choice.run,
    })),
    { text: "Cancel", style: "cancel" as const },
  ]);
}

/** Full-screen photos and videos. A swipe goes to the next tile of the grid it came from. */
export function ViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const start = useMemo(() => viewerList(), []);
  const [items, setItems] = useState<MediaItem[]>(start.items);
  const [index, setIndex] = useState(() =>
    Math.max(0, start.items.findIndex((item) => item.id === id)),
  );
  const [bars, setBars] = useState(true);
  const [info, setInfo] = useState(false);
  const actions = useMediaActions();
  const locked = start.locked;
  const item = items[index];

  // After Android restores a killed app, the grid's list is gone. The viewer then closes.
  useEffect(() => {
    if (!item && router.canGoBack()) router.back();
  }, [item]);

  if (!item) return null;

  // Trash and Private take the item out of this list. The next one shows, or the viewer closes.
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
    actions.favorite.mutate({ ids: [current.id], favorite });
  }

  function more(current: MediaItem) {
    const ids = [current.id];
    const choices: Choice[] = locked
      ? [
          {
            label: "Move out of Private",
            run: () => actions.unhide.mutate(ids, { onSuccess: () => drop(current) }),
          },
          {
            label: "Delete forever",
            danger: true,
            run: () =>
              actions.deletePrivate.mutate(ids, {
                onSuccess: () => drop(current),
              }),
          },
        ]
      : [
          {
            label: "Move to Private",
            run: () => actions.hide.mutate(ids, { onSuccess: () => drop(current) }),
          },
          {
            label: "Move to trash",
            danger: true,
            run: () => actions.trash.mutate(ids, { onSuccess: () => drop(current) }),
          },
        ];
    choose(current.fileName, choices);
  }

  return (
    <View style={[styles.screen, { backgroundColor: viewer.canvas }]}>
      <FlatList
        data={items}
        horizontal
        pagingEnabled
        initialScrollIndex={index}
        getItemLayout={(_, at) => ({ length: width, offset: width * at, index: at })}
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
              locked={locked}
            />
          ) : (
            <PhotoPage
              item={entry}
              width={width}
              height={height}
              locked={locked}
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
            style={[styles.top, { paddingTop: insets.top, backgroundColor: viewer.bar }]}
          >
            <ViewerButton icon="back" label="Back" onPress={() => router.back()} />
            <View style={styles.actions}>
              {locked ? null : (
                <ViewerButton
                  icon={item.favorite ? "heartFill" : "heart"}
                  label={item.favorite ? "Remove from favorites" : "Add to favorites"}
                  onPress={() => toggleFavorite(item)}
                />
              )}
              <ViewerButton
                icon="info"
                label="Info"
                onPress={() => setInfo((open) => !open)}
              />
              <ViewerButton icon="more" label="More" onPress={() => more(item)} />
            </View>
          </Animated.View>
          <Animated.View
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(150)}
            style={[
              styles.bottom,
              { paddingBottom: insets.bottom + 12, backgroundColor: viewer.bar },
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
