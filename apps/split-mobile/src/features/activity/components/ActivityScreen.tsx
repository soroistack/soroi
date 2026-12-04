import { router } from "expo-router";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActivityRow } from "~/features/activity/components/ActivityRow";
import { useActivity } from "~/features/api/queries";
import { fonts, useColors } from "~/features/theme/theme";
import { ScreenState } from "~/features/ui/components/ScreenState";

/** Every change in every group of the workspace, newest first. A row opens its group. */
export function ActivityScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const activity = useActivity();

  if (!activity.data)
    return (
      <ScreenState
        error={activity.error}
        onRetry={() => void activity.refetch()}
      />
    );
  const items = activity.data.pages.flatMap((page) => page.items);

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        styles.list,
        { paddingBottom: insets.bottom + 24 },
      ]}
      ItemSeparatorComponent={() => (
        <View style={[styles.line, { backgroundColor: colors.line }]} />
      )}
      refreshControl={
        <RefreshControl
          refreshing={activity.isRefetching && !activity.isFetchingNextPage}
          onRefresh={() => void activity.refetch()}
          tintColor={colors.accent}
        />
      }
      onEndReachedThreshold={0.4}
      onEndReached={() => {
        if (activity.hasNextPage) void activity.fetchNextPage();
      }}
      ListEmptyComponent={
        <Text style={[styles.empty, { color: colors.fgSubtle }]}>
          Nothing has happened yet. Every change shows up here.
        </Text>
      }
      renderItem={({ item }) => (
        <ActivityRow
          item={item}
          showGroup
          onPress={() =>
            router.push({
              pathname: "/group/[id]",
              params: { id: item.groupId },
            })
          }
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16 },
  line: { height: StyleSheet.hairlineWidth },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    textAlign: "center",
    paddingVertical: 32,
  },
});
