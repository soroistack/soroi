import { router, Stack } from "expo-router";
import { Platform, RefreshControl, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGroups } from "~/features/api/queries";
import { EmptyGroups } from "~/features/groups/components/EmptyGroups";
import { GroupRow } from "~/features/groups/components/GroupRow";
import { Totals } from "~/features/groups/components/Totals";
import { easeOut, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { ScreenState } from "~/features/ui/components/ScreenState";

export function GroupsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const groups = useGroups();

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerLargeTitle: Platform.OS === "ios",
          headerTransparent: Platform.OS === "ios",
          headerBlurEffect: "systemChromeMaterial",
          headerRight: () => (
            <View style={styles.actions}>
              <HeaderButton
                icon="activity"
                label="Activity"
                onPress={() => router.push("/activity")}
              />
              <HeaderButton
                icon="account"
                label="Settings"
                onPress={() => router.push("/settings")}
              />
            </View>
          ),
        }}
      />
      {groups.data ? (
        <Animated.FlatList
          data={groups.data}
          keyExtractor={(group) => group.id}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[
            styles.list,
            { paddingBottom: insets.bottom + 96 },
          ]}
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          ListHeaderComponent={
            groups.data.length ? <Totals groups={groups.data} /> : undefined
          }
          ListEmptyComponent={<EmptyGroups />}
          refreshControl={
            <RefreshControl
              refreshing={groups.isRefetching}
              onRefresh={() => void groups.refetch()}
              tintColor={colors.accent}
            />
          }
          renderItem={({ item, index }) => (
            <Animated.View
              entering={FadeInDown.duration(280)
                .delay(Math.min(index, 8) * 40)
                .easing(easeOut)}
            >
              <GroupRow group={item} />
            </Animated.View>
          )}
        />
      ) : (
        <ScreenState
          error={groups.error}
          onRetry={() => void groups.refetch()}
        />
      )}
      {groups.data?.length ? (
        <View
          style={[
            styles.bottom,
            {
              paddingBottom: insets.bottom + 12,
              backgroundColor: colors.canvas,
            },
          ]}
        >
          <Button
            label="New group"
            kind="primary"
            onPress={() => router.push("/new-group")}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  actions: { flexDirection: "row", gap: 4 },
  list: { padding: 16, gap: 0 },
  gap: { height: 10 },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
