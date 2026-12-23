import { useRef, useState } from "react";
import { Stack } from "expo-router";
import { Platform, RefreshControl, StyleSheet, View } from "react-native";
import Animated, {
  FadeInDown,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";
import { AccountButton } from "~/features/pages/components/AccountButton";
import { EmptyPages } from "~/features/pages/components/EmptyPages";
import { NewPageButton } from "~/features/pages/components/NewPageButton";
import { PageRow } from "~/features/pages/components/PageRow";
import { PagesHeader } from "~/features/pages/components/PagesHeader";
import { usePages } from "~/features/store/use-pages";
import { syncNow, useSyncState } from "~/features/sync/sync-state";
import { easeOut, useColors } from "~/features/theme/theme";

export function PagesScreen() {
  const colors = useColors();
  const [query, setQuery] = useState("");
  const pages = usePages(query);
  const sync = useSyncState();
  const android = Platform.OS === "android";
  // Rows stagger in on the first load only. Later changes slide instead, so the list never feels slow.
  const firstLoad = useRef(true);
  const staggered = firstLoad.current;
  if (pages.length > 0) firstLoad.current = false;

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={
          android
            ? { headerShown: false }
            : {
                headerLargeTitle: true,
                headerTransparent: true,
                headerBlurEffect: "systemChromeMaterial",
                headerSearchBarOptions: {
                  placeholder: "Search pages",
                  onChangeText: (e) => setQuery(e.nativeEvent.text),
                  onCancelButtonPress: () => setQuery(""),
                  tintColor: colors.accent,
                  textColor: colors.fg,
                },
                headerRight: () => <AccountButton />,
              }
        }
      />
      <Animated.FlatList
        data={pages}
        keyExtractor={(p) => p.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        itemLayoutAnimation={LinearTransition.duration(220).easing(easeOut)}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        ListHeaderComponent={
          android ? <PagesHeader query={query} onQuery={setQuery} /> : undefined
        }
        ListEmptyComponent={<EmptyPages searching={query.trim().length > 0} />}
        refreshControl={
          sync.account ? (
            <RefreshControl
              refreshing={sync.running}
              onRefresh={() => void syncNow()}
              tintColor={colors.accent}
            />
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <Animated.View
            entering={
              staggered
                ? FadeInDown.duration(280)
                    .delay(Math.min(index, 8) * 40)
                    .easing(easeOut)
                : FadeInDown.duration(220).easing(easeOut)
            }
            exiting={FadeOut.duration(160)}
          >
            <PageRow page={item} showUnsynced={Boolean(sync.account)} />
          </Animated.View>
        )}
      />
      <NewPageButton />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingTop: 8, paddingBottom: 120 },
  gap: { height: 10 },
});
